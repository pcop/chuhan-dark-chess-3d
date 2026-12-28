import {
  BOARD_COLS,
  BOARD_ROWS,
  BoardCoord,
  FIFTY_MOVE_LIMIT,
  GameEvent,
  GameMode,
  GameState,
  GameStateSnapshot,
  GameVariant,
  Move,
  Piece,
  PieceType,
  RuleConfig,
  Side,
} from './types';
import {
  applyXiangqiMove,
  areGeneralsFacing,
  createXiangqiInitialState,
  getAllXiangqiLegalMoves,
  getXiangqiLegalMovesForPiece,
  hasCrossedRiver,
  isInCheck,
  isInPalace,
  isInXiangqiBounds,
  isOnOwnSide,
} from './xiangqiRules';

export {
  areGeneralsFacing,
  hasCrossedRiver,
  isInCheck,
  isInPalace,
  isInXiangqiBounds,
  isOnOwnSide,
};

export const PIECE_RANKS: Record<PieceType, number> = {
  general: 7,
  advisor: 6,
  elephant: 5,
  chariot: 4,
  horse: 3,
  cannon: 2,
  soldier: 1,
};

export const PIECE_COUNTS: Record<PieceType, number> = {
  general: 1,
  advisor: 2,
  elephant: 2,
  chariot: 2,
  horse: 2,
  cannon: 2,
  soldier: 5,
};

export const PIECE_CHARS: Record<Side, Record<PieceType, string>> = {
  red: {
    general: '帥',
    advisor: '仕',
    elephant: '相',
    chariot: '俥',
    horse: '傌',
    cannon: '炮',
    soldier: '兵',
  },
  black: {
    general: '將',
    advisor: '士',
    elephant: '象',
    chariot: '車',
    horse: '馬',
    cannon: '包',
    soldier: '卒',
  },
};

export const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function oppositeSide(side: Side): Side {
  return side === 'red' ? 'black' : 'red';
}

export function isInBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

export function coordsEqual(a: BoardCoord, b: BoardCoord): boolean {
  return a.row === b.row && a.col === b.col;
}

function createRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function clonePieces(pieces: Record<string, Piece>): Record<string, Piece> {
  const out: Record<string, Piece> = {};
  for (const id of Object.keys(pieces)) {
    const p = pieces[id];
    out[id] = {
      ...p,
      pos: p.pos ? { row: p.pos.row, col: p.pos.col } : null,
    };
  }
  return out;
}

function cloneBoard(board: (string | null)[][]): (string | null)[][] {
  return board.map((row) => row.slice());
}

export function toSnapshot(state: GameStateSnapshot): GameStateSnapshot {
  return {
    variant: state.variant,
    board: cloneBoard(state.board),
    pieces: clonePieces(state.pieces),
    currentTurn: state.currentTurn,
    playerSides: { ...state.playerSides },
    currentPlayerIndex: state.currentPlayerIndex,
    turnNumber: state.turnNumber,
    noProgressMoves: state.noProgressMoves,
    chainPieceId: state.chainPieceId,
    chainCount: state.chainCount,
    capturedOrder: {
      red: state.capturedOrder.red.slice(),
      black: state.capturedOrder.black.slice(),
    },
    inCheckSide: state.inCheckSide,
    lastMove: state.lastMove
      ? {
          from: { row: state.lastMove.from.row, col: state.lastMove.from.col },
          to: { row: state.lastMove.to.row, col: state.lastMove.to.col },
        }
      : null,
    winner: state.winner,
    winReason: state.winReason,
  };
}

export function createInitialState(
  seed?: number,
  variant: GameVariant = 'dark'
): GameState {
  if (variant === 'xiangqi') {
    return createXiangqiInitialState();
  }

  const rng = createRng(seed);
  const pieceList: Piece[] = [];
  const sides: Side[] = ['red', 'black'];
  const types: PieceType[] = [
    'general',
    'advisor',
    'elephant',
    'chariot',
    'horse',
    'cannon',
    'soldier',
  ];

  for (const side of sides) {
    for (const type of types) {
      const count = PIECE_COUNTS[type];
      for (let i = 0; i < count; i++) {
        pieceList.push({
          id: `${side}_${type}_${i}`,
          side,
          type,
          rank: PIECE_RANKS[type],
          char: PIECE_CHARS[side][type],
          revealed: false,
          alive: true,
          pos: null,
        });
      }
    }
  }

  // Fisher-Yates shuffle
  for (let i = pieceList.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pieceList[i], pieceList[j]] = [pieceList[j], pieceList[i]];
  }

  const board: (string | null)[][] = Array.from({ length: BOARD_ROWS }, () =>
    Array<string | null>(BOARD_COLS).fill(null)
  );
  const pieces: Record<string, Piece> = {};

  let idx = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = pieceList[idx++];
      p.pos = { row: r, col: c };
      board[r][c] = p.id;
      pieces[p.id] = p;
    }
  }

  return {
    variant: 'dark',
    board,
    pieces,
    currentTurn: null,
    playerSides: { p1: null, p2: null },
    currentPlayerIndex: 0,
    turnNumber: 1,
    noProgressMoves: 0,
    chainPieceId: null,
    chainCount: 0,
    capturedOrder: { red: [], black: [] },
    inCheckSide: null,
    lastMove: null,
    winner: null,
    winReason: null,
    history: [],
  };
}

/**
 * Non-cannon capture legality between two revealed pieces.
 * - Different sides required
 * - Soldier beats General; General cannot beat Soldier
 * - Otherwise attacker.rank >= defender.rank
 */
export function canCapture(attacker: Piece, defender: Piece): boolean {
  if (!attacker.alive || !defender.alive) return false;
  if (!attacker.revealed || !defender.revealed) return false;
  if (attacker.side === defender.side) return false;
  if (attacker.type === 'cannon') return false;
  if (attacker.type === 'soldier' && defender.type === 'general') return true;
  if (attacker.type === 'general' && defender.type === 'soldier') return false;
  return attacker.rank >= defender.rank;
}

export function getLegalMovesForPiece(
  state: GameStateSnapshot,
  pieceId: string,
  rules: RuleConfig,
  capturesOnly = false
): Move[] {
  if (state.variant === 'xiangqi') {
    return getXiangqiLegalMovesForPiece(state, pieceId, capturesOnly);
  }
  const piece = state.pieces[pieceId];
  if (!piece || !piece.alive || !piece.revealed || !piece.pos) return [];

  const moves: Move[] = [];
  const { row, col } = piece.pos;

  // Adjacent orthogonal moves / non-cannon captures
  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = row + dr;
    const nc = col + dc;
    if (!isInBounds(nr, nc)) continue;
    const targetId = state.board[nr][nc];
    if (targetId === null) {
      if (!capturesOnly) {
        moves.push({
          kind: 'move',
          from: { row, col },
          to: { row: nr, col: nc },
        });
      }
    } else if (piece.type !== 'cannon') {
      const target = state.pieces[targetId];
      if (target && canCapture(piece, target)) {
        moves.push({
          kind: 'capture',
          from: { row, col },
          to: { row: nr, col: nc },
        });
      }
    }
  }

  // Cannon jump captures along all 4 orthogonal rays
  if (piece.type === 'cannon') {
    for (const [dr, dc] of ORTHO_DIRS) {
      let nr = row + dr;
      let nc = col + dc;
      let screenPos: BoardCoord | null = null;

      while (isInBounds(nr, nc)) {
        const occId = state.board[nr][nc];
        if (occId !== null) {
          if (screenPos === null) {
            screenPos = { row: nr, col: nc };
          } else {
            const target = state.pieces[occId];
            if (target && target.alive) {
              if (target.revealed) {
                if (target.side !== piece.side) {
                  moves.push({
                    kind: 'capture',
                    from: { row, col },
                    to: { row: nr, col: nc },
                    screenPos,
                    isBlindCannon: false,
                  });
                }
              } else if (rules.cannonCaptureFaceDown) {
                moves.push({
                  kind: 'capture',
                  from: { row, col },
                  to: { row: nr, col: nc },
                  screenPos,
                  isBlindCannon: true,
                });
              }
            }
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }
  }

  return moves;
}

export function getAllLegalMoves(
  state: GameStateSnapshot,
  rules: RuleConfig
): Move[] {
  if (state.winner !== null) return [];
  if (state.variant === 'xiangqi') {
    return getAllXiangqiLegalMoves(state);
  }

  if (state.chainPieceId !== null) {
    const chainPiece = state.pieces[state.chainPieceId];
    if (!chainPiece || !chainPiece.alive || !chainPiece.pos) return [];
    const followUps = getLegalMovesForPiece(state, state.chainPieceId, rules, true);
    return [
      ...followUps,
      {
        kind: 'end_chain',
        from: { row: chainPiece.pos.row, col: chainPiece.pos.col },
      },
    ];
  }

  const moves: Move[] = [];

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const id = state.board[r][c];
      if (!id) continue;
      const p = state.pieces[id];
      if (!p.alive) continue;
      if (!p.revealed) {
        moves.push({ kind: 'flip', from: { row: r, col: c } });
      } else if (state.currentTurn !== null && p.side === state.currentTurn) {
        moves.push(...getLegalMovesForPiece(state, id, rules, false));
      }
    }
  }

  return moves;
}

export function countAliveBySide(state: GameStateSnapshot): {
  red: number;
  black: number;
  unrevealed: number;
} {
  let red = 0;
  let black = 0;
  let unrevealed = 0;
  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (!p.alive) continue;
    if (p.side === 'red') red++;
    else black++;
    if (!p.revealed) unrevealed++;
  }
  return { red, black, unrevealed };
}

function getNextSideAfterMove(state: GameStateSnapshot): Side | null {
  if (!state.currentTurn) return null;
  return oppositeSide(state.currentTurn);
}

function checkPostTurnGameOver(
  next: GameStateSnapshot,
  rules: RuleConfig
): { winner: Side | 'draw'; reason: GameStateSnapshot['winReason'] } | null {
  const counts = countAliveBySide(next);
  if (counts.red === 0 && counts.black === 0) {
    return { winner: 'draw', reason: 'eliminated' };
  }
  if (counts.red === 0) {
    return { winner: 'black', reason: 'eliminated' };
  }
  if (counts.black === 0) {
    return { winner: 'red', reason: 'eliminated' };
  }

  if (next.noProgressMoves >= FIFTY_MOVE_LIMIT) {
    return { winner: 'draw', reason: 'fifty_move_rule' };
  }

  // Only check no-moves when sides are established and not mid-chain
  if (next.currentTurn !== null && next.chainPieceId === null) {
    const legal = getAllLegalMoves(next, rules);
    if (legal.length === 0) {
      return { winner: oppositeSide(next.currentTurn), reason: 'no_moves' };
    }
  }

  return null;
}

function isMoveEqual(a: Move, b: Move): boolean {
  if (a.kind !== b.kind) return false;
  if (!coordsEqual(a.from, b.from)) return false;
  if ((a.to === undefined) !== (b.to === undefined)) return false;
  if (a.to && b.to && !coordsEqual(a.to, b.to)) return false;
  return true;
}

/**
 * Pure move application returning cloned updated GameState and rich GameEvent.
 */
export function applyMove(
  state: GameState,
  move: Move,
  rules: RuleConfig,
  recordHistory = true
): { nextState: GameState; event: GameEvent } {
  if (state.variant === 'xiangqi') {
    return applyXiangqiMove(state, move, toSnapshot, recordHistory);
  }
  const legal = getAllLegalMoves(state, rules);
  const matchedMove = legal.find((m) => isMoveEqual(m, move));
  if (!matchedMove) {
    throw new Error(
      `Illegal move: ${move.kind} (${move.from.row},${move.from.col}) -> ${
        move.to ? `(${move.to.row},${move.to.col})` : 'none'
      }`
    );
  }

  const nextHistory = recordHistory
    ? state.chainPieceId === null
      ? [...state.history, toSnapshot(state)]
      : state.history.slice()
    : state.history.slice();

  const next: GameState = {
    ...toSnapshot(state),
    history: nextHistory,
  };

  const actorId = next.board[matchedMove.from.row][matchedMove.from.col];
  if (!actorId) throw new Error('Actor piece missing from board');
  const actor = next.pieces[actorId];

  let capturedPiece: Piece | undefined;
  let wasFriendlyFire = false;
  let wasFirstFlip = false;
  let wasSoldierKillsGeneral = false;
  let wasHighRankCannonKill = false;
  let chainDepth = 0;

  if (matchedMove.kind === 'flip') {
    actor.revealed = true;
    next.noProgressMoves = 0;

    if (next.currentTurn === null) {
      wasFirstFlip = true;
      next.playerSides = {
        p1: actor.side,
        p2: oppositeSide(actor.side),
      };
      next.currentTurn = oppositeSide(actor.side);
      next.currentPlayerIndex = 1;
    } else {
      next.currentTurn = getNextSideAfterMove(next);
      next.currentPlayerIndex = next.currentPlayerIndex === 0 ? 1 : 0;
    }
    next.turnNumber += 1;
    next.chainPieceId = null;
    next.chainCount = 0;
    next.lastMove = null;
    next.inCheckSide = null;
  } else if (matchedMove.kind === 'move' && matchedMove.to) {
    next.board[matchedMove.from.row][matchedMove.from.col] = null;
    next.board[matchedMove.to.row][matchedMove.to.col] = actor.id;
    actor.pos = { row: matchedMove.to.row, col: matchedMove.to.col };
    next.noProgressMoves += 1;
    next.currentTurn = getNextSideAfterMove(next);
    next.currentPlayerIndex = next.currentPlayerIndex === 0 ? 1 : 0;
    next.turnNumber += 1;
    next.chainPieceId = null;
    next.chainCount = 0;
    next.lastMove = {
      from: { row: matchedMove.from.row, col: matchedMove.from.col },
      to: { row: matchedMove.to.row, col: matchedMove.to.col },
    };
    next.inCheckSide = null;
  } else if (matchedMove.kind === 'capture' && matchedMove.to) {
    const defId = next.board[matchedMove.to.row][matchedMove.to.col];
    if (!defId) throw new Error('Capture target missing');
    const defender = next.pieces[defId];

    if (matchedMove.isBlindCannon && !defender.revealed) {
      defender.revealed = true;
    }

    wasFriendlyFire = defender.side === actor.side;
    wasSoldierKillsGeneral =
      !wasFriendlyFire && actor.type === 'soldier' && defender.type === 'general';
    wasHighRankCannonKill =
      !wasFriendlyFire && actor.type === 'cannon' && defender.rank >= 4;

    // Clone snapshot of captured piece for event before marking removed
    capturedPiece = {
      ...defender,
      pos: defender.pos ? { ...defender.pos } : null,
    };

    defender.alive = false;
    defender.pos = null;
    next.capturedOrder[defender.side].push(defender.id);

    next.board[matchedMove.from.row][matchedMove.from.col] = null;
    next.board[matchedMove.to.row][matchedMove.to.col] = actor.id;
    actor.pos = { row: matchedMove.to.row, col: matchedMove.to.col };
    next.noProgressMoves = 0;
    next.lastMove = {
      from: { row: matchedMove.from.row, col: matchedMove.from.col },
      to: { row: matchedMove.to.row, col: matchedMove.to.col },
    };
    next.inCheckSide = null;

    // Check elimination immediately before chain continuation
    const counts = countAliveBySide(next);
    const someoneEliminated = counts.red === 0 || counts.black === 0;

    if (
      !someoneEliminated &&
      rules.allowChainCapture &&
      !wasFriendlyFire &&
      getLegalMovesForPiece(next, actor.id, rules, true).length > 0
    ) {
      next.chainPieceId = actor.id;
      next.chainCount = state.chainCount + 1;
      chainDepth = next.chainCount;
      // Keep same player's turn
    } else {
      chainDepth = state.chainCount > 0 ? state.chainCount + 1 : 0;
      next.chainPieceId = null;
      next.chainCount = 0;
      next.currentTurn = getNextSideAfterMove(next);
      next.currentPlayerIndex = next.currentPlayerIndex === 0 ? 1 : 0;
      next.turnNumber += 1;
    }
  } else if (matchedMove.kind === 'end_chain') {
    next.chainPieceId = null;
    next.chainCount = 0;
    next.currentTurn = getNextSideAfterMove(next);
    next.currentPlayerIndex = next.currentPlayerIndex === 0 ? 1 : 0;
    next.turnNumber += 1;
  }

  const endCheck = checkPostTurnGameOver(next, rules);
  let gameOver: GameEvent['gameOver'];
  if (endCheck && endCheck.reason) {
    next.winner = endCheck.winner;
    next.winReason = endCheck.reason;
    gameOver = { winner: endCheck.winner, reason: endCheck.reason };
  }

  const isKeyMoment = Boolean(
    wasSoldierKillsGeneral ||
      wasHighRankCannonKill ||
      wasFriendlyFire ||
      chainDepth >= 2 ||
      gameOver
  );

  const event: GameEvent = {
    move: matchedMove,
    actorPiece: { ...actor, pos: actor.pos ? { ...actor.pos } : null },
    capturedPiece,
    wasFriendlyFire,
    wasFirstFlip,
    wasSoldierKillsGeneral,
    wasHighRankCannonKill,
    chainDepth,
    isKeyMoment,
    gameOver,
  };

  return { nextState: next, event };
}

export function undoMove(state: GameState, mode: GameMode): GameState | null {
  if (state.history.length === 0) return null;

  const history = state.history.slice();
  if (mode === 'pvp') {
    const snap = history.pop()!;
    return {
      ...toSnapshot(snap),
      history,
    };
  }

  // PvE: pop until restoring latest snapshot belonging to human player (index 0) and not mid-chain
  while (history.length > 0) {
    const snap = history.pop()!;
    if (snap.currentPlayerIndex === 0 && snap.chainPieceId === null) {
      return {
        ...toSnapshot(snap),
        history,
      };
    }
  }
  return null;
}

export function resignGame(state: GameState, resigningSide: Side): GameState {
  if (state.winner !== null) return state;
  return {
    ...toSnapshot(state),
    history: state.history.slice(),
    winner: oppositeSide(resigningSide),
    winReason: 'resigned',
  };
}

export function agreeDraw(state: GameState): GameState {
  if (state.winner !== null) return state;
  return {
    ...toSnapshot(state),
    history: state.history.slice(),
    winner: 'draw',
    winReason: 'draw_agreed',
  };
}

export function getSideStats(state: GameStateSnapshot, side: Side) {
  const counts: Record<PieceType, { total: number; alive: number; revealed: number; captured: number }> = {
    general: { total: 1, alive: 0, revealed: 0, captured: 0 },
    advisor: { total: 2, alive: 0, revealed: 0, captured: 0 },
    elephant: { total: 2, alive: 0, revealed: 0, captured: 0 },
    chariot: { total: 2, alive: 0, revealed: 0, captured: 0 },
    horse: { total: 2, alive: 0, revealed: 0, captured: 0 },
    cannon: { total: 2, alive: 0, revealed: 0, captured: 0 },
    soldier: { total: 5, alive: 0, revealed: 0, captured: 0 },
  };
  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (p.side !== side) continue;
    if (p.alive) {
      counts[p.type].alive += 1;
      if (p.revealed) counts[p.type].revealed += 1;
    } else {
      counts[p.type].captured += 1;
    }
  }
  return counts;
}
