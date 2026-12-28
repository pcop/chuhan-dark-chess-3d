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
  BoardCoord,
  GameState,
  GameStateSnapshot,
  Move,
  Piece,
  PieceType,
  RuleConfig,
  Side,
  XIANGQI_COLS,
  XIANGQI_ROWS,
} from './types';
import {
  getAllXiangqiLegalMoves,
  hasCrossedRiver,
  isInPalace,
  isInXiangqiBounds,
  isOnOwnSide,
} from './xiangqiRules';

// ============================================================================
// Dark Chess (4x8) AI
// ============================================================================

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

  const detMoves = legal.filter((m) => m.kind !== 'flip' && !m.isBlindCannon);
  if (detMoves.length === 0) {
    return evaluateBoard(state, aiSide, rules);
  }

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

function chooseDarkAIMove(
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

  const ordered = legal.slice().sort((a, b) => {
    const scoreOrd = (m: Move) =>
      m.kind === 'capture' ? (m.isBlindCannon ? 1 : 3) : m.kind === 'move' ? 2 : 0;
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
      const nextDepth = 2;
      sc = alphaBeta(nextState, nextDepth, -Infinity, Infinity, aiSide, rules);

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

    sc += ((m.from.row * 7 + m.from.col) % 5) * 0.1;

    if (sc > bestScore) {
      bestScore = sc;
      bestMove = m;
    }
  }

  void getLegalMovesForPiece;
  return bestMove;
}

// ============================================================================
// Standard Xiangqi (9x10) AI
// ============================================================================

const XQ_BASE_VALUE: Record<PieceType, number> = {
  general: 10000,
  chariot: 900,
  cannon: 450,
  horse: 400,
  advisor: 200,
  elephant: 200,
  soldier: 100,
};

// Piece-Square Tables from Red's perspective (row 0 = Black baseline, row 9 = Red baseline).
// Black pieces index using mirrored row = 9 - row.
const PST_SOLDIER: readonly (readonly number[])[] = [
  [0, 5, 10, 15, 18, 15, 10, 5, 0],
  [10, 20, 35, 50, 55, 50, 35, 20, 10],
  [10, 25, 40, 58, 65, 58, 40, 25, 10],
  [8, 22, 36, 48, 55, 48, 36, 22, 8],
  [5, 18, 28, 36, 42, 36, 28, 18, 5],
  [2, 0, 12, 0, 16, 0, 12, 0, 2],
  [0, 0, 4, 0, 8, 0, 4, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
];

const PST_CANNON: readonly (readonly number[])[] = [
  [10, 14, 18, 22, 24, 22, 18, 14, 10],
  [10, 14, 16, 20, 22, 20, 16, 14, 10],
  [8, 12, 18, 24, 28, 24, 18, 12, 8],
  [6, 10, 14, 20, 26, 20, 14, 10, 6],
  [4, 8, 14, 18, 24, 18, 14, 8, 4],
  [4, 8, 12, 16, 22, 16, 12, 8, 4],
  [2, 6, 10, 14, 20, 14, 10, 6, 2],
  [4, 8, 10, 16, 30, 16, 10, 8, 4],
  [2, 4, 6, 10, 12, 10, 6, 4, 2],
  [0, 2, 4, 8, 10, 8, 4, 2, 0],
];

const PST_HORSE: readonly (readonly number[])[] = [
  [4, 10, 16, 18, 16, 18, 16, 10, 4],
  [8, 18, 28, 34, 30, 34, 28, 18, 8],
  [10, 26, 36, 42, 38, 42, 36, 26, 10],
  [8, 22, 34, 40, 42, 40, 34, 22, 8],
  [6, 18, 30, 36, 38, 36, 30, 18, 6],
  [4, 14, 26, 30, 32, 30, 26, 14, 4],
  [0, 10, 20, 24, 24, 24, 20, 10, 0],
  [-4, 8, 18, 20, 14, 20, 18, 8, -4],
  [-6, 2, 8, 8, -18, 8, 8, 2, -6],
  [-10, -4, 2, 4, 0, 4, 2, -4, -10],
];

const PST_CHARIOT: readonly (readonly number[])[] = [
  [18, 24, 26, 34, 32, 34, 26, 24, 18],
  [20, 28, 30, 40, 38, 40, 30, 28, 20],
  [16, 24, 28, 36, 34, 36, 28, 24, 16],
  [14, 22, 26, 34, 32, 34, 26, 22, 14],
  [16, 24, 28, 36, 34, 36, 28, 24, 16],
  [12, 20, 24, 32, 30, 32, 24, 20, 12],
  [8, 16, 20, 28, 26, 28, 20, 16, 8],
  [6, 14, 18, 26, 24, 26, 18, 14, 6],
  [4, 14, 16, 24, 20, 24, 16, 14, 4],
  [-12, 10, 12, 22, 14, 22, 12, 10, -12],
];

const PST_ADVISOR: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 6, 0, 6, 0, 0, 0],
  [0, 0, 0, 0, 22, 0, 0, 0, 0],
  [0, 0, 0, 8, 0, 8, 0, 0, 0],
];

const PST_ELEPHANT: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 12, 0, 0, 0, 12, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [4, 0, 0, 0, 24, 0, 0, 0, 4],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 6, 0, 0, 0, 6, 0, 0],
];

const PST_GENERAL: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, -10, -12, -10, 0, 0, 0],
  [0, 0, 0, 0, 2, 0, 0, 0, 0],
  [0, 0, 0, 10, 16, 10, 0, 0, 0],
];

const PST_BY_TYPE: Record<PieceType, readonly (readonly number[])[]> = {
  soldier: PST_SOLDIER,
  cannon: PST_CANNON,
  horse: PST_HORSE,
  chariot: PST_CHARIOT,
  advisor: PST_ADVISOR,
  elephant: PST_ELEPHANT,
  general: PST_GENERAL,
};

function getXqPieceScore(type: PieceType, side: Side, row: number, col: number): number {
  let base = XQ_BASE_VALUE[type];
  if (type === 'soldier' && hasCrossedRiver(row, side)) {
    base = 200;
  }
  const pstRow = side === 'red' ? row : 9 - row;
  return base + PST_BY_TYPE[type][pstRow][col];
}

// Fast mutable board representation for Xiangqi Alpha-Beta & Quiescence Search
interface WorkPiece {
  side: Side;
  type: PieceType;
  row: number;
  col: number;
  alive: boolean;
}

interface WorkMove {
  piece: WorkPiece;
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  captured: WorkPiece | null;
  orderScore: number;
}

interface WorkBoard {
  board: (WorkPiece | null)[][];
  redPieces: WorkPiece[];
  blackPieces: WorkPiece[];
  redGen: WorkPiece | null;
  blackGen: WorkPiece | null;
}

const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const HORSE_STEPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
];

const REVERSE_HORSE_CHECKS: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [2, 1, 1, 1],
  [2, -1, 1, -1],
  [-2, 1, -1, 1],
  [-2, -1, -1, -1],
  [1, 2, 1, 1],
  [-1, 2, -1, 1],
  [1, -2, 1, -1],
  [-1, -2, -1, -1],
];

function buildWorkBoard(state: GameStateSnapshot): WorkBoard {
  const board: (WorkPiece | null)[][] = Array.from({ length: XIANGQI_ROWS }, () =>
    Array<WorkPiece | null>(XIANGQI_COLS).fill(null)
  );
  const redPieces: WorkPiece[] = [];
  const blackPieces: WorkPiece[] = [];
  let redGen: WorkPiece | null = null;
  let blackGen: WorkPiece | null = null;

  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (!p.alive || !p.pos) continue;
    const wp: WorkPiece = {
      side: p.side,
      type: p.type,
      row: p.pos.row,
      col: p.pos.col,
      alive: true,
    };
    board[wp.row][wp.col] = wp;
    if (wp.side === 'red') {
      redPieces.push(wp);
      if (wp.type === 'general') redGen = wp;
    } else {
      blackPieces.push(wp);
      if (wp.type === 'general') blackGen = wp;
    }
  }

  return { board, redPieces, blackPieces, redGen, blackGen };
}

function areWorkGeneralsFacing(wb: WorkBoard): boolean {
  const rg = wb.redGen;
  const bg = wb.blackGen;
  if (!rg || !bg || !rg.alive || !bg.alive) return false;
  if (rg.col !== bg.col) return false;
  const col = rg.col;
  const minR = rg.row < bg.row ? rg.row : bg.row;
  const maxR = rg.row > bg.row ? rg.row : bg.row;
  for (let r = minR + 1; r < maxR; r++) {
    if (wb.board[r][col] !== null) return false;
  }
  return true;
}

function isWorkInCheck(wb: WorkBoard, side: Side): boolean {
  const gen = side === 'red' ? wb.redGen : wb.blackGen;
  if (!gen || !gen.alive) return false;
  const gr = gen.row;
  const gc = gen.col;
  const enemy: Side = side === 'red' ? 'black' : 'red';

  // Chariot & Cannon orthogonal rays
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = gr + dr;
    let nc = gc + dc;
    let seenScreen = false;
    while (nr >= 0 && nr < XIANGQI_ROWS && nc >= 0 && nc < XIANGQI_COLS) {
      const p = wb.board[nr][nc];
      if (p !== null) {
        if (!seenScreen) {
          if (p.side === enemy && p.type === 'chariot') return true;
          seenScreen = true;
        } else {
          if (p.side === enemy && p.type === 'cannon') return true;
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  // Horse attacks
  for (const [hdr, hdc, ldr, ldc] of REVERSE_HORSE_CHECKS) {
    const hr = gr + hdr;
    const hc = gc + hdc;
    if (hr < 0 || hr >= XIANGQI_ROWS || hc < 0 || hc >= XIANGQI_COLS) continue;
    const p = wb.board[hr][hc];
    if (p !== null && p.side === enemy && p.type === 'horse') {
      if (wb.board[gr + ldr][gc + ldc] === null) return true;
    }
  }

  // Soldier attacks
  const sf = side === 'red' ? gr - 1 : gr + 1;
  if (sf >= 0 && sf < XIANGQI_ROWS) {
    const p = wb.board[sf][gc];
    if (p !== null && p.side === enemy && p.type === 'soldier') return true;
  }
  if (hasCrossedRiver(gr, enemy)) {
    if (gc > 0) {
      const p = wb.board[gr][gc - 1];
      if (p !== null && p.side === enemy && p.type === 'soldier') return true;
    }
    if (gc + 1 < XIANGQI_COLS) {
      const p = wb.board[gr][gc + 1];
      if (p !== null && p.side === enemy && p.type === 'soldier') return true;
    }
  }

  return false;
}

function makeWorkMove(wb: WorkBoard, m: WorkMove): void {
  wb.board[m.fromRow][m.fromCol] = null;
  if (m.captured) {
    m.captured.alive = false;
  }
  wb.board[m.toRow][m.toCol] = m.piece;
  m.piece.row = m.toRow;
  m.piece.col = m.toCol;
}

function unmakeWorkMove(wb: WorkBoard, m: WorkMove): void {
  wb.board[m.fromRow][m.fromCol] = m.piece;
  m.piece.row = m.fromRow;
  m.piece.col = m.fromCol;
  wb.board[m.toRow][m.toCol] = m.captured;
  if (m.captured) {
    m.captured.alive = true;
  }
}

function generateWorkLegalMoves(
  wb: WorkBoard,
  side: Side,
  capturesOnly: boolean
): WorkMove[] {
  const list = side === 'red' ? wb.redPieces : wb.blackPieces;
  const moves: WorkMove[] = [];

  const tryPush = (piece: WorkPiece, nr: number, nc: number) => {
    const target = wb.board[nr][nc];
    if (target === null) {
      if (capturesOnly) return;
    } else if (target.side === side) {
      return;
    }

    const fromRow = piece.row;
    const fromCol = piece.col;

    // Make temporarily to verify legality
    wb.board[fromRow][fromCol] = null;
    if (target) target.alive = false;
    wb.board[nr][nc] = piece;
    piece.row = nr;
    piece.col = nc;

    const illegal = isWorkInCheck(wb, side) || areWorkGeneralsFacing(wb);

    // Unmake
    wb.board[fromRow][fromCol] = piece;
    piece.row = fromRow;
    piece.col = fromCol;
    wb.board[nr][nc] = target;
    if (target) target.alive = true;

    if (illegal) return;

    // MVV-LVA ordering + positional delta
    let orderScore: number;
    if (target) {
      const victimVal = getXqPieceScore(target.type, target.side, nr, nc);
      const attackerVal = XQ_BASE_VALUE[piece.type];
      orderScore = 20000 + victimVal * 10 - attackerVal;
    } else {
      orderScore =
        getXqPieceScore(piece.type, piece.side, nr, nc) -
        getXqPieceScore(piece.type, piece.side, fromRow, fromCol);
    }

    moves.push({
      piece,
      fromRow,
      fromCol,
      toRow: nr,
      toCol: nc,
      captured: target,
      orderScore,
    });
  };

  for (let i = 0; i < list.length; i++) {
    const piece = list[i];
    if (!piece.alive) continue;
    const r = piece.row;
    const c = piece.col;

    switch (piece.type) {
      case 'general': {
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (isInPalace(nr, nc, side)) tryPush(piece, nr, nc);
        }
        break;
      }
      case 'advisor': {
        for (const [dr, dc] of DIAG_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (isInPalace(nr, nc, side)) tryPush(piece, nr, nc);
        }
        break;
      }
      case 'elephant': {
        for (const [dr, dc] of DIAG_DIRS) {
          const nr = r + dr * 2;
          const nc = c + dc * 2;
          if (!isInXiangqiBounds(nr, nc) || !isOnOwnSide(nr, side)) continue;
          if (wb.board[r + dr][c + dc] !== null) continue;
          tryPush(piece, nr, nc);
        }
        break;
      }
      case 'chariot': {
        for (const [dr, dc] of ORTHO_DIRS) {
          let nr = r + dr;
          let nc = c + dc;
          while (isInXiangqiBounds(nr, nc)) {
            const occ = wb.board[nr][nc];
            if (occ === null) {
              if (!capturesOnly) tryPush(piece, nr, nc);
            } else {
              if (occ.side !== side) tryPush(piece, nr, nc);
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }
      case 'horse': {
        for (const [dr, dc, ldr, ldc] of HORSE_STEPS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!isInXiangqiBounds(nr, nc)) continue;
          if (wb.board[r + ldr][c + ldc] !== null) continue;
          tryPush(piece, nr, nc);
        }
        break;
      }
      case 'cannon': {
        for (const [dr, dc] of ORTHO_DIRS) {
          let nr = r + dr;
          let nc = c + dc;
          let seenScreen = false;
          while (isInXiangqiBounds(nr, nc)) {
            const occ = wb.board[nr][nc];
            if (occ === null) {
              if (!seenScreen && !capturesOnly) tryPush(piece, nr, nc);
            } else if (!seenScreen) {
              seenScreen = true;
            } else {
              if (occ.side !== side) tryPush(piece, nr, nc);
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }
      case 'soldier': {
        const fwd = side === 'red' ? -1 : 1;
        const fr = r + fwd;
        if (isInXiangqiBounds(fr, c)) tryPush(piece, fr, c);
        if (hasCrossedRiver(r, side)) {
          if (c > 0) tryPush(piece, r, c - 1);
          if (c + 1 < XIANGQI_COLS) tryPush(piece, r, c + 1);
        }
        break;
      }
    }
  }

  moves.sort((a, b) => b.orderScore - a.orderScore);
  return moves;
}

function evaluateWorkBoard(wb: WorkBoard, sideToMove: Side): number {
  let redScore = 0;
  for (let i = 0; i < wb.redPieces.length; i++) {
    const p = wb.redPieces[i];
    if (p.alive) redScore += getXqPieceScore(p.type, 'red', p.row, p.col);
  }
  let blackScore = 0;
  for (let i = 0; i < wb.blackPieces.length; i++) {
    const p = wb.blackPieces[i];
    if (p.alive) blackScore += getXqPieceScore(p.type, 'black', p.row, p.col);
  }

  // Check bonus/penalty
  if (isWorkInCheck(wb, 'black')) redScore += 35;
  if (isWorkInCheck(wb, 'red')) blackScore += 35;

  const diff = redScore - blackScore;
  return sideToMove === 'red' ? diff : -diff;
}

interface SearchContext {
  deadline: number;
  nodes: number;
  aborted: boolean;
  useQuiescence: boolean;
}

const MATE_SCORE = 100000;

function quiescence(
  wb: WorkBoard,
  side: Side,
  alpha: number,
  beta: number,
  qDepth: number,
  ply: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && performance.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const inCheck = isWorkInCheck(wb, side);
  if (!inCheck) {
    const standPat = evaluateWorkBoard(wb, side);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return standPat;
  } else if (qDepth <= 0) {
    return evaluateWorkBoard(wb, side);
  }

  const moves = generateWorkLegalMoves(wb, side, !inCheck);
  if (moves.length === 0) {
    return inCheck ? -MATE_SCORE + ply : alpha;
  }

  const nextSide: Side = side === 'red' ? 'black' : 'red';
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    makeWorkMove(wb, m);
    const score = -quiescence(wb, nextSide, -beta, -alpha, qDepth - 1, ply + 1, ctx);
    unmakeWorkMove(wb, m);

    if (ctx.aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function negamax(
  wb: WorkBoard,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && performance.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const moves = generateWorkLegalMoves(wb, side, false);
  if (moves.length === 0) {
    // Both checkmate and stalemate are losses in Xiangqi
    return -MATE_SCORE + ply;
  }

  if (depth <= 0) {
    if (ctx.useQuiescence) {
      return quiescence(wb, side, alpha, beta, 3, ply, ctx);
    }
    return evaluateWorkBoard(wb, side);
  }

  const nextSide: Side = side === 'red' ? 'black' : 'red';
  let best = -Infinity;

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    makeWorkMove(wb, m);
    const score = -negamax(wb, nextSide, depth - 1, -beta, -alpha, ply + 1, ctx);
    unmakeWorkMove(wb, m);

    if (ctx.aborted) return 0;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

function matchLegalMove(legal: Move[], wm: WorkMove): Move {
  const found = legal.find(
    (m) =>
      m.from.row === wm.fromRow &&
      m.from.col === wm.fromCol &&
      m.to?.row === wm.toRow &&
      m.to?.col === wm.toCol
  );
  if (found) return found;
  // Fallback (should never happen since move generators agree)
  const fallback: Move = {
    kind: wm.captured ? 'capture' : 'move',
    from: { row: wm.fromRow, col: wm.fromCol },
    to: { row: wm.toRow, col: wm.toCol },
  };
  return fallback;
}

function chooseXiangqiAIMove(
  state: GameState,
  difficulty: AIDifficulty
): Move {
  const legal = getAllXiangqiLegalMoves(state);
  if (legal.length === 0) {
    throw new Error('Xiangqi AI requested move when no legal moves exist');
  }
  if (legal.length === 1) return legal[0];

  const aiSide: Side = state.currentTurn ?? 'black';
  const nextSide: Side = aiSide === 'red' ? 'black' : 'red';
  const wb = buildWorkBoard(state);
  const rootMoves = generateWorkLegalMoves(wb, aiSide, false);
  if (rootMoves.length === 0) return legal[0];

  // Easy AI: 1-ply evaluation with noticeable random blunders
  if (difficulty === 'easy') {
    const scored: { move: WorkMove; score: number }[] = [];
    for (const m of rootMoves) {
      makeWorkMove(wb, m);
      const oppMoves = generateWorkLegalMoves(wb, nextSide, false);
      let sc: number;
      if (oppMoves.length === 0) {
        sc = MATE_SCORE - 1;
      } else {
        sc = -evaluateWorkBoard(wb, nextSide);
      }
      unmakeWorkMove(wb, m);
      // Add large random noise so easy AI makes human-like mistakes
      scored.push({ move: m, score: sc + (Math.random() - 0.5) * 320 });
    }
    scored.sort((a, b) => b.score - a.score);
    const pickPool = Math.min(3, scored.length);
    const chosen =
      Math.random() < 0.7
        ? scored[0].move
        : scored[Math.floor(Math.random() * pickPool)].move;
    return matchLegalMove(legal, chosen);
  }

  // Normal AI: 2-ply Alpha-Beta with slight randomness
  if (difficulty === 'normal') {
    const ctx: SearchContext = {
      deadline: performance.now() + 140,
      nodes: 0,
      aborted: false,
      useQuiescence: false,
    };

    let bestMove = rootMoves[0];
    let bestScore = -Infinity;

    for (const m of rootMoves) {
      makeWorkMove(wb, m);
      const raw = -negamax(wb, nextSide, 1, -Infinity, Infinity, 1, ctx);
      unmakeWorkMove(wb, m);
      if (ctx.aborted) break;

      // Preserve exact mate preference while adding mild jitter to normal moves
      const jitter = Math.abs(raw) > MATE_SCORE - 500 ? 0 : (Math.random() - 0.5) * 28;
      const sc = raw + jitter;
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = m;
      }
    }
    return matchLegalMove(legal, bestMove);
  }

  // Hard AI: Iterative Deepening up to 3-ply Alpha-Beta + Quiescence Search (< 200ms budget)
  const deadline = performance.now() + 185;
  let overallBest = rootMoves[0];

  for (let targetDepth = 1; targetDepth <= 3; targetDepth++) {
    const ctx: SearchContext = {
      deadline: targetDepth === 1 ? Infinity : deadline,
      nodes: 0,
      aborted: false,
      useQuiescence: targetDepth >= 2,
    };

    // Place previous iteration's best move first for strong alpha-beta pruning
    const pvIdx = rootMoves.indexOf(overallBest);
    if (pvIdx > 0) {
      rootMoves.splice(pvIdx, 1);
      rootMoves.unshift(overallBest);
    }

    let iterBest = rootMoves[0];
    let iterBestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (let i = 0; i < rootMoves.length; i++) {
      const m = rootMoves[i];
      makeWorkMove(wb, m);
      const score = -negamax(wb, nextSide, targetDepth - 1, -beta, -alpha, 1, ctx);
      unmakeWorkMove(wb, m);

      if (ctx.aborted) break;

      if (score > iterBestScore) {
        iterBestScore = score;
        iterBest = m;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    if (!ctx.aborted) {
      overallBest = iterBest;
      // Immediate forced checkmate found — no need to search deeper
      if (iterBestScore >= MATE_SCORE - 10) break;
    } else {
      break;
    }

    if (performance.now() >= deadline - 15) break;
  }

  void ({} as BoardCoord);
  return matchLegalMove(legal, overallBest);
}

// ============================================================================
// Unified AI Entry Point
// ============================================================================

export function chooseAIMove(
  state: GameState,
  difficulty: AIDifficulty,
  rules: RuleConfig
): Move {
  if (state.variant === 'xiangqi') {
    return chooseXiangqiAIMove(state, difficulty);
  }
  return chooseDarkAIMove(state, difficulty, rules);
}
