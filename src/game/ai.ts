import {
  applyMove,
  canCapture,
  countAliveBySide,
  getAllLegalMoves,
  getLegalMovesForPiece,
  isInBounds,
  oppositeSide,
  ORTHO_DIRS,
} from './rules';
import {
  AIDifficulty,
  GameState,
  GameStateSnapshot,
  Move,
  Piece,
  PieceType,
  RuleConfig,
  Side,
} from './types';

const BASE_MATERIAL: Record<PieceType, number> = {
  general: 900,
  advisor: 460,
  elephant: 260,
  chariot: 170,
  horse: 110,
  cannon: 280,
  soldier: 85,
};

function dynamicPieceValue(
  piece: Piece,
  enemyGeneralAlive: boolean,
  aliveTotal: number
): number {
  let val = BASE_MATERIAL[piece.type];
  if (piece.type === 'soldier') {
    val = enemyGeneralAlive ? 135 : 70;
  } else if (piece.type === 'cannon') {
    // Cannons lose potency when board empties out
    val = Math.round(160 + (aliveTotal / 32) * 190);
  }
  return val;
}

function getUnrevealedPool(state: GameStateSnapshot): Piece[] {
  const pool: Piece[] = [];
  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (p.alive && !p.revealed) pool.push(p);
  }
  return pool;
}

function isPieceThreatenedBy(
  state: GameStateSnapshot,
  target: Piece,
  attackerSide: Side,
  rules: RuleConfig
): number {
  if (!target.alive || !target.revealed || !target.pos) return 0;
  let maxRisk = 0;

  // Adjacent non-cannon threats
  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = target.pos.row + dr;
    const nc = target.pos.col + dc;
    if (!isInBounds(nr, nc)) continue;
    const id = state.board[nr][nc];
    if (!id) continue;
    const p = state.pieces[id];
    if (p.alive && p.revealed && p.side === attackerSide && canCapture(p, target)) {
      maxRisk = Math.max(maxRisk, 1);
    }
  }

  // Cannon ray threats
  if (maxRisk === 0) {
    for (const [dr, dc] of ORTHO_DIRS) {
      let nr = target.pos.row + dr;
      let nc = target.pos.col + dc;
      let seenScreen = false;
      while (isInBounds(nr, nc)) {
        const id = state.board[nr][nc];
        if (id) {
          if (!seenScreen) {
            seenScreen = true;
          } else {
            const p = state.pieces[id];
            if (p.alive && p.revealed && p.side === attackerSide && p.type === 'cannon') {
              maxRisk = 1;
            }
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
      if (maxRisk > 0) break;
    }
  }

  void rules;
  return maxRisk;
}

function evaluateBoard(
  state: GameStateSnapshot,
  aiSide: Side,
  rules: RuleConfig
): number {
  const enemy = oppositeSide(aiSide);

  if (state.winner === aiSide) return 100000 - state.turnNumber;
  if (state.winner === enemy) return -100000 + state.turnNumber;
  if (state.winner === 'draw') return -200;

  const counts = countAliveBySide(state);
  const aliveTotal = counts.red + counts.black;

  let aiGeneralAlive = false;
  let enemyGeneralAlive = false;
  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (!p.alive || p.type !== 'general') continue;
    if (p.side === aiSide) aiGeneralAlive = true;
    else enemyGeneralAlive = true;
  }

  let score = 0;
  const aiPieces: Piece[] = [];
  const enemyPieces: Piece[] = [];

  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (!p.alive) continue;
    if (p.side === aiSide) {
      aiPieces.push(p);
      const val = dynamicPieceValue(p, enemyGeneralAlive, aliveTotal);
      score += p.revealed ? val : val * 0.92;
      if (p.revealed && p.pos) {
        // Hanging penalty
        if (isPieceThreatenedBy(state, p, enemy, rules)) {
          score -= val * 0.42;
        }
        // Slight central mobility bonus
        const centerDist = Math.abs(p.pos.row - 1.5) + Math.abs(p.pos.col - 3.5);
        score += (5 - centerDist) * 2;
      }
    } else {
      enemyPieces.push(p);
      const val = dynamicPieceValue(p, aiGeneralAlive, aliveTotal);
      score -= p.revealed ? val : val * 0.92;
      if (p.revealed && p.pos) {
        if (isPieceThreatenedBy(state, p, aiSide, rules)) {
          score += val * 0.34;
        }
      }
    }
  }

  // Endgame pursuit bonus to avoid stalling into 50-move draws when ahead
  if (counts.unrevealed === 0 && aiPieces.length > 0 && enemyPieces.length > 0) {
    let minChaseDist = 12;
    for (const a of aiPieces) {
      if (!a.pos || !a.revealed) continue;
      for (const e of enemyPieces) {
        if (!e.pos || !e.revealed) continue;
        if (a.type === 'cannon' || canCapture(a, e)) {
          const d = Math.abs(a.pos.row - e.pos.row) + Math.abs(a.pos.col - e.pos.col);
          if (d < minChaseDist) minChaseDist = d;
        }
      }
    }
    if (score > 80) {
      score += (12 - minChaseDist) * 6;
    }
  }

  return score;
}

/**
 * Expected-value heuristic for flipping a hidden tile at (row, col),
 * accounting for remaining unrevealed pool and immediate adjacent threats/captures.
 */
function scoreFlipMove(
  state: GameStateSnapshot,
  move: Move,
  aiSide: Side,
  rules: RuleConfig
): number {
  const pool = getUnrevealedPool(state);
  if (pool.length === 0) return -9999;

  const enemy = oppositeSide(aiSide);
  const { row, col } = move.from;
  const counts = countAliveBySide(state);
  const aliveTotal = counts.red + counts.black;

  // Gather revealed neighbors
  const neighbors: Piece[] = [];
  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = row + dr;
    const nc = col + dc;
    if (!isInBounds(nr, nc)) continue;
    const id = state.board[nr][nc];
    if (!id) continue;
    const p = state.pieces[id];
    if (p.alive && p.revealed) neighbors.push(p);
  }

  let totalEv = 0;
  for (const cand of pool) {
    const val = dynamicPieceValue(cand, true, aliveTotal);
    const fakeCand: Piece = { ...cand, revealed: true, pos: { row, col } };
    let delta = 0;

    if (cand.side === aiSide) {
      // Friendly reveal: check if neighbors can immediately capture us
      let maxNeighborThreat = false;
      let bestTarget = 0;
      for (const n of neighbors) {
        if (n.side === enemy) {
          if (canCapture(n, fakeCand)) maxNeighborThreat = true;
          if (canCapture(fakeCand, n)) {
            bestTarget = Math.max(bestTarget, dynamicPieceValue(n, true, aliveTotal));
          }
        }
      }
      delta += maxNeighborThreat ? -val * 0.65 : val * 0.08 + bestTarget * 0.25;
    } else {
      // Enemy reveal: good if our adjacent piece can immediately gobble it!
      let canKillIt = false;
      let risksOurPiece = 0;
      for (const n of neighbors) {
        if (n.side === aiSide) {
          if (canCapture(n, fakeCand)) canKillIt = true;
          if (canCapture(fakeCand, n)) {
            risksOurPiece = Math.max(risksOurPiece, dynamicPieceValue(n, true, aliveTotal));
          }
        }
      }
      delta += canKillIt ? val * 0.6 : -risksOurPiece * 0.45;
    }

    // Penalize opening next to huge enemy general/advisor blindly
    if (neighbors.length === 0) delta += 15;
    totalEv += delta;
  }

  // Slight safety bonus when flipping away from enemy cannons
  let cannonDanger = 0;
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = row + dr;
    let nc = col + dc;
    let seen = false;
    while (isInBounds(nr, nc)) {
      const id = state.board[nr][nc];
      if (id) {
        if (!seen) seen = true;
        else {
          const p = state.pieces[id];
          if (p.alive && p.revealed && p.side === enemy && p.type === 'cannon') {
            cannonDanger = 1;
          }
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  void rules;
  return evaluateBoard(state, aiSide, rules) + totalEv / pool.length + 12 - cannonDanger * 38;
}

/**
 * Expected value of blind cannon capture on a hidden tile.
 */
function scoreBlindCannonMove(
  state: GameStateSnapshot,
  move: Move,
  aiSide: Side,
  rules: RuleConfig
): number {
  const pool = getUnrevealedPool(state);
  if (pool.length === 0 || !move.to) return -9999;
  const counts = countAliveBySide(state);
  const aliveTotal = counts.red + counts.black;
  const enemy = oppositeSide(aiSide);

  let ev = 0;
  for (const cand of pool) {
    const val = dynamicPieceValue(cand, true, aliveTotal);
    if (cand.side === enemy) {
      ev += val * 0.95;
    } else {
      // Friendly fire hurts!
      ev -= val * 1.15;
    }
  }
  return evaluateBoard(state, aiSide, rules) + ev / pool.length;
}

function alphaBeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  aiSide: Side,
  rules: RuleConfig
): number {
  if (depth <= 0 || state.winner !== null) {
    return evaluateBoard(state, aiSide, rules);
  }

  const legal = getAllLegalMoves(state, rules);
  if (legal.length === 0) return evaluateBoard(state, aiSide, rules);

  // Only branch deterministically on non-flip / non-blind moves; treat flips as terminal leaf EV
  const detMoves = legal.filter((m) => m.kind !== 'flip' && !m.isBlindCannon);
  if (detMoves.length === 0) {
    return evaluateBoard(state, aiSide, rules);
  }

  // Order captures first for better pruning
  detMoves.sort((a, b) => (b.kind === 'capture' ? 1 : 0) - (a.kind === 'capture' ? 1 : 0));

  const maximizing = state.currentTurn === aiSide;

  if (maximizing) {
    let best = -Infinity;
    for (const m of detMoves) {
      const { nextState } = applyMove(state, m, rules, false);
      const nextDepth = nextState.chainPieceId !== null ? depth : depth - 1;
      const val = alphaBeta(nextState, nextDepth, alpha, beta, aiSide, rules);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of detMoves) {
      const { nextState } = applyMove(state, m, rules, false);
      const nextDepth = nextState.chainPieceId !== null ? depth : depth - 1;
      const val = alphaBeta(nextState, nextDepth, alpha, beta, aiSide, rules);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseAIMove(
  state: GameState,
  difficulty: AIDifficulty,
  rules: RuleConfig
): Move {
  const legal = getAllLegalMoves(state, rules);
  if (legal.length === 0) {
    throw new Error('AI requested move when no legal moves exist');
  }
  if (legal.length === 1) return legal[0];

  const aiSide = state.currentTurn ?? 'black';

  // Easy AI: 實習菜鳥阿明
  if (difficulty === 'easy') {
    if (state.chainPieceId !== null) {
      if (Math.random() < 0.45) {
        const end = legal.find((m) => m.kind === 'end_chain');
        if (end) return end;
      }
    }
    const caps = legal.filter((m) => m.kind === 'capture' && !m.isBlindCannon);
    if (caps.length > 0 && Math.random() < 0.45) {
      return caps[Math.floor(Math.random() * caps.length)];
    }
    return legal[Math.floor(Math.random() * legal.length)];
  }

  // Normal AI: 爆肝組長老王 (1-ply + slight jitter)
  if (difficulty === 'normal') {
    let bestMove = legal[0];
    let bestScore = -Infinity;

    for (const m of legal) {
      let sc = 0;
      if (m.kind === 'flip') {
        sc = scoreFlipMove(state, m, aiSide, rules) + (Math.random() - 0.5) * 35;
      } else if (m.isBlindCannon) {
        sc = scoreBlindCannonMove(state, m, aiSide, rules) + (Math.random() - 0.5) * 40;
      } else {
        const { nextState } = applyMove(state, m, rules, false);
        sc = evaluateBoard(nextState, aiSide, rules) + (Math.random() - 0.5) * 28;
        // Bonus for soldier capturing general
        if (m.kind === 'capture' && m.to) {
          const attId = state.board[m.from.row][m.from.col];
          const defId = state.board[m.to.row][m.to.col];
          if (attId && defId) {
            const att = state.pieces[attId];
            const def = state.pieces[defId];
            if (att.type === 'soldier' && def.type === 'general') sc += 320;
          }
        }
      }
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = m;
      }
    }
    return bestMove;
  }

  // Hard AI: 腹黑總監曹董 (Depth-3 Alpha-Beta + Expectimax flip EV)
  if (state.chainPieceId !== null) {
    // Compare continuing chain vs ending chain
    const endMove = legal.find((m) => m.kind === 'end_chain');
    let bestMove = endMove ?? legal[0];
    let bestScore = endMove
      ? evaluateBoard(applyMove(state, endMove, rules, false).nextState, aiSide, rules)
      : -Infinity;

    for (const m of legal) {
      if (m.kind === 'end_chain') continue;
      if (m.isBlindCannon) {
        const sc = scoreBlindCannonMove(state, m, aiSide, rules);
        if (sc > bestScore) {
          bestScore = sc;
          bestMove = m;
        }
      } else {
        const { nextState } = applyMove(state, m, rules, false);
        const sc = alphaBeta(nextState, 2, -Infinity, Infinity, aiSide, rules);
        if (sc > bestScore) {
          bestScore = sc;
          bestMove = m;
        }
      }
    }
    return bestMove;
  }

  let bestMove = legal[0];
  let bestScore = -Infinity;

  // Order captures first to speed up evaluation
  const ordered = legal.slice().sort((a, b) => {
    const scoreOrd = (m: Move) => (m.kind === 'capture' ? (m.isBlindCannon ? 1 : 3) : m.kind === 'move' ? 2 : 0);
    return scoreOrd(b) - scoreOrd(a);
  });

  for (const m of ordered) {
    let sc = 0;
    if (m.kind === 'flip') {
      sc = scoreFlipMove(state, m, aiSide, rules);
    } else if (m.isBlindCannon) {
      sc = scoreBlindCannonMove(state, m, aiSide, rules);
    } else {
      const { nextState } = applyMove(state, m, rules, false);
      const nextDepth = nextState.chainPieceId !== null ? 2 : 2;
      sc = alphaBeta(nextState, nextDepth, -Infinity, Infinity, aiSide, rules);

      // Avoid repeating silly idle move if piece has immediate capture next
      if (m.kind === 'capture' && m.to) {
        const attId = state.board[m.from.row][m.from.col];
        const defId = state.board[m.to.row][m.to.col];
        if (attId && defId) {
          const att = state.pieces[attId];
          const def = state.pieces[defId];
          if (att.type === 'soldier' && def.type === 'general') sc += 260;
        }
      }
    }

    // Tiny deterministic tie-breaker using coordinates
    sc += ((m.from.row * 7 + m.from.col) % 5) * 0.1;

    if (sc > bestScore) {
      bestScore = sc;
      bestMove = m;
    }
  }

  // Fallback safety guard
  void getLegalMovesForPiece;
  return bestMove;
}
