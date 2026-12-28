import {
  BoardCoord,
  GameEvent,
  GameState,
  GameStateSnapshot,
  Move,
  Piece,
  PieceType,
  Side,
  XIANGQI_COLS,
  XIANGQI_NO_PROGRESS_LIMIT,
  XIANGQI_ROWS,
} from './types';

const XIANGQI_PIECE_RANKS: Record<PieceType, number> = {
  general: 7,
  advisor: 6,
  elephant: 5,
  chariot: 4,
  horse: 3,
  cannon: 2,
  soldier: 1,
};

const XIANGQI_PIECE_CHARS: Record<Side, Record<PieceType, string>> = {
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

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

/** [dr, dc, legDr, legDc] from horse position */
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

/**
 * Reverse horse attack lookup from target square (tr, tc):
 * [horseDr, horseDc, legDrFromTarget, legDcFromTarget]
 */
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

function opposite(side: Side): Side {
  return side === 'red' ? 'black' : 'red';
}

export function isInXiangqiBounds(row: number, col: number): boolean {
  return row >= 0 && row < XIANGQI_ROWS && col >= 0 && col < XIANGQI_COLS;
}

export function isInPalace(row: number, col: number, side: Side): boolean {
  if (col < 3 || col > 5) return false;
  return side === 'red' ? row >= 7 && row <= 9 : row >= 0 && row <= 2;
}

export function isOnOwnSide(row: number, side: Side): boolean {
  return side === 'red' ? row >= 5 && row <= 9 : row >= 0 && row <= 4;
}

export function hasCrossedRiver(row: number, side: Side): boolean {
  return side === 'red' ? row <= 4 : row >= 5;
}

interface InitialPlacement {
  side: Side;
  type: PieceType;
  index: number;
  row: number;
  col: number;
}

const INITIAL_PLACEMENTS: ReadonlyArray<InitialPlacement> = [
  // Black (top: row 0..4)
  { side: 'black', type: 'chariot', index: 0, row: 0, col: 0 },
  { side: 'black', type: 'horse', index: 0, row: 0, col: 1 },
  { side: 'black', type: 'elephant', index: 0, row: 0, col: 2 },
  { side: 'black', type: 'advisor', index: 0, row: 0, col: 3 },
  { side: 'black', type: 'general', index: 0, row: 0, col: 4 },
  { side: 'black', type: 'advisor', index: 1, row: 0, col: 5 },
  { side: 'black', type: 'elephant', index: 1, row: 0, col: 6 },
  { side: 'black', type: 'horse', index: 1, row: 0, col: 7 },
  { side: 'black', type: 'chariot', index: 1, row: 0, col: 8 },
  { side: 'black', type: 'cannon', index: 0, row: 2, col: 1 },
  { side: 'black', type: 'cannon', index: 1, row: 2, col: 7 },
  { side: 'black', type: 'soldier', index: 0, row: 3, col: 0 },
  { side: 'black', type: 'soldier', index: 1, row: 3, col: 2 },
  { side: 'black', type: 'soldier', index: 2, row: 3, col: 4 },
  { side: 'black', type: 'soldier', index: 3, row: 3, col: 6 },
  { side: 'black', type: 'soldier', index: 4, row: 3, col: 8 },

  // Red (bottom: row 5..9)
  { side: 'red', type: 'soldier', index: 0, row: 6, col: 0 },
  { side: 'red', type: 'soldier', index: 1, row: 6, col: 2 },
  { side: 'red', type: 'soldier', index: 2, row: 6, col: 4 },
  { side: 'red', type: 'soldier', index: 3, row: 6, col: 6 },
  { side: 'red', type: 'soldier', index: 4, row: 6, col: 8 },
  { side: 'red', type: 'cannon', index: 0, row: 7, col: 1 },
  { side: 'red', type: 'cannon', index: 1, row: 7, col: 7 },
  { side: 'red', type: 'chariot', index: 0, row: 9, col: 0 },
  { side: 'red', type: 'horse', index: 0, row: 9, col: 1 },
  { side: 'red', type: 'elephant', index: 0, row: 9, col: 2 },
  { side: 'red', type: 'advisor', index: 0, row: 9, col: 3 },
  { side: 'red', type: 'general', index: 0, row: 9, col: 4 },
  { side: 'red', type: 'advisor', index: 1, row: 9, col: 5 },
  { side: 'red', type: 'elephant', index: 1, row: 9, col: 6 },
  { side: 'red', type: 'horse', index: 1, row: 9, col: 7 },
  { side: 'red', type: 'chariot', index: 1, row: 9, col: 8 },
];

export function createXiangqiInitialState(): GameState {
  const board: (string | null)[][] = Array.from({ length: XIANGQI_ROWS }, () =>
    Array<string | null>(XIANGQI_COLS).fill(null)
  );
  const pieces: Record<string, Piece> = {};

  for (const spec of INITIAL_PLACEMENTS) {
    const id = `${spec.side}_${spec.type}_${spec.index}`;
    const piece: Piece = {
      id,
      side: spec.side,
      type: spec.type,
      rank: XIANGQI_PIECE_RANKS[spec.type],
      char: XIANGQI_PIECE_CHARS[spec.side][spec.type],
      revealed: true,
      alive: true,
      pos: { row: spec.row, col: spec.col },
    };
    pieces[id] = piece;
    board[spec.row][spec.col] = id;
  }

  return {
    variant: 'xiangqi',
    board,
    pieces,
    currentTurn: 'red',
    playerSides: { p1: 'red', p2: 'black' },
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

export function findGeneral(
  state: GameStateSnapshot,
  side: Side
): Piece | null {
  const std = state.pieces[`${side}_general_0`];
  if (std && std.alive && std.pos && std.side === side && std.type === 'general') {
    return std;
  }
  for (const id of Object.keys(state.pieces)) {
    const p = state.pieces[id];
    if (p.alive && p.pos && p.side === side && p.type === 'general') {
      return p;
    }
  }
  return null;
}

/**
 * Flying General rule (王不見王): returns true if both generals share a column
 * with no intervening pieces.
 */
export function areGeneralsFacing(state: GameStateSnapshot): boolean {
  const redGen = findGeneral(state, 'red');
  const blackGen = findGeneral(state, 'black');
  if (!redGen?.pos || !blackGen?.pos) return false;
  if (redGen.pos.col !== blackGen.pos.col) return false;

  const col = redGen.pos.col;
  const minRow = Math.min(redGen.pos.row, blackGen.pos.row);
  const maxRow = Math.max(redGen.pos.row, blackGen.pos.row);
  for (let r = minRow + 1; r < maxRow; r++) {
    if (state.board[r][col] !== null) return false;
  }
  return true;
}

/**
 * Returns true if `side`'s general is currently under attack by an enemy piece.
 */
export function isInCheck(state: GameStateSnapshot, side: Side): boolean {
  const general = findGeneral(state, side);
  if (!general?.pos) return false;

  const { row: gr, col: gc } = general.pos;
  const enemy = opposite(side);

  // 1. Orthogonal rays: enemy chariot (0 screens) or enemy cannon (1 screen)
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = gr + dr;
    let nc = gc + dc;
    let seenScreen = false;
    while (isInXiangqiBounds(nr, nc)) {
      const id = state.board[nr][nc];
      if (id !== null) {
        const p = state.pieces[id];
        if (!seenScreen) {
          if (p && p.alive && p.side === enemy && p.type === 'chariot') {
            return true;
          }
          seenScreen = true;
        } else {
          if (p && p.alive && p.side === enemy && p.type === 'cannon') {
            return true;
          }
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  // 2. Enemy horse attacks (checking horse's leg relative to horse position)
  for (const [hdr, hdc, ldr, ldc] of REVERSE_HORSE_CHECKS) {
    const hr = gr + hdr;
    const hc = gc + hdc;
    if (!isInXiangqiBounds(hr, hc)) continue;
    const id = state.board[hr][hc];
    if (id === null) continue;
    const p = state.pieces[id];
    if (p && p.alive && p.side === enemy && p.type === 'horse') {
      const lr = gr + ldr;
      const lc = gc + ldc;
      if (state.board[lr][lc] === null) {
        return true;
      }
    }
  }

  // 3. Enemy soldier attacks
  // Enemy advances toward `side`'s baseline:
  // If side === 'red', enemy is black (moves row+1), so attacker is at (gr-1, gc) or sideways if crossed river
  // If side === 'black', enemy is red (moves row-1), so attacker is at (gr+1, gc) or sideways if crossed river
  const soldierFromRow = side === 'red' ? gr - 1 : gr + 1;
  if (isInXiangqiBounds(soldierFromRow, gc)) {
    const id = state.board[soldierFromRow][gc];
    if (id !== null) {
      const p = state.pieces[id];
      if (p && p.alive && p.side === enemy && p.type === 'soldier') {
        return true;
      }
    }
  }
  if (hasCrossedRiver(gr, enemy)) {
    for (const dc of [-1, 1]) {
      const sc = gc + dc;
      if (!isInXiangqiBounds(gr, sc)) continue;
      const id = state.board[gr][sc];
      if (id !== null) {
        const p = state.pieces[id];
        if (p && p.alive && p.side === enemy && p.type === 'soldier') {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Generates pseudo-legal moves (ignoring self-check and flying-general).
 */
export function getXiangqiPseudoMovesForPiece(
  state: GameStateSnapshot,
  pieceId: string,
  capturesOnly = false
): Move[] {
  const piece = state.pieces[pieceId];
  if (!piece || !piece.alive || !piece.pos) return [];

  const moves: Move[] = [];
  const { row, col } = piece.pos;
  const from: BoardCoord = { row, col };

  const pushTarget = (nr: number, nc: number) => {
    const targetId = state.board[nr][nc];
    if (targetId === null) {
      if (!capturesOnly) {
        moves.push({ kind: 'move', from, to: { row: nr, col: nc } });
      }
    } else {
      const target = state.pieces[targetId];
      if (target && target.alive && target.side !== piece.side) {
        moves.push({ kind: 'capture', from, to: { row: nr, col: nc } });
      }
    }
  };

  switch (piece.type) {
    case 'general': {
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInPalace(nr, nc, piece.side)) {
          pushTarget(nr, nc);
        }
      }
      break;
    }

    case 'advisor': {
      for (const [dr, dc] of DIAG_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInPalace(nr, nc, piece.side)) {
          pushTarget(nr, nc);
        }
      }
      break;
    }

    case 'elephant': {
      for (const [dr, dc] of DIAG_DIRS) {
        const eyeR = row + dr;
        const eyeC = col + dc;
        const nr = row + dr * 2;
        const nc = col + dc * 2;
        if (!isInXiangqiBounds(nr, nc)) continue;
        if (!isOnOwnSide(nr, piece.side)) continue;
        if (state.board[eyeR][eyeC] !== null) continue; // blocked elephant eye
        pushTarget(nr, nc);
      }
      break;
    }

    case 'chariot': {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        while (isInXiangqiBounds(nr, nc)) {
          const occId = state.board[nr][nc];
          if (occId === null) {
            if (!capturesOnly) {
              moves.push({ kind: 'move', from, to: { row: nr, col: nc } });
            }
          } else {
            const target = state.pieces[occId];
            if (target && target.alive && target.side !== piece.side) {
              moves.push({ kind: 'capture', from, to: { row: nr, col: nc } });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'horse': {
      for (const [dr, dc, legDr, legDc] of HORSE_STEPS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!isInXiangqiBounds(nr, nc)) continue;
        const legR = row + legDr;
        const legC = col + legDc;
        if (state.board[legR][legC] !== null) continue; // hobbled horse leg
        pushTarget(nr, nc);
      }
      break;
    }

    case 'cannon': {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        let screenPos: BoardCoord | null = null;
        while (isInXiangqiBounds(nr, nc)) {
          const occId = state.board[nr][nc];
          if (occId === null) {
            if (screenPos === null && !capturesOnly) {
              moves.push({ kind: 'move', from, to: { row: nr, col: nc } });
            }
          } else if (screenPos === null) {
            screenPos = { row: nr, col: nc };
          } else {
            const target = state.pieces[occId];
            if (target && target.alive && target.side !== piece.side) {
              moves.push({
                kind: 'capture',
                from,
                to: { row: nr, col: nc },
                screenPos,
              });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'soldier': {
      const forward = piece.side === 'red' ? -1 : 1;
      const fr = row + forward;
      if (isInXiangqiBounds(fr, col)) {
        pushTarget(fr, col);
      }
      if (hasCrossedRiver(row, piece.side)) {
        if (isInXiangqiBounds(row, col - 1)) pushTarget(row, col - 1);
        if (isInXiangqiBounds(row, col + 1)) pushTarget(row, col + 1);
      }
      break;
    }
  }

  return moves;
}

/**
 * Temporarily applies a move in-place to check self-check and flying-general,
 * then restores the board and pieces cleanly.
 */
function leavesSelfIllegal(
  state: GameStateSnapshot,
  piece: Piece,
  to: BoardCoord
): boolean {
  const from = piece.pos!;
  const capturedId = state.board[to.row][to.col];
  const capturedPiece = capturedId ? state.pieces[capturedId] : null;
  const savedCapturedPos = capturedPiece?.pos ?? null;
  const savedCapturedAlive = capturedPiece?.alive ?? false;

  state.board[from.row][from.col] = null;
  state.board[to.row][to.col] = piece.id;
  piece.pos = { row: to.row, col: to.col };
  if (capturedPiece) {
    capturedPiece.alive = false;
    capturedPiece.pos = null;
  }

  let illegal = false;
  try {
    illegal = isInCheck(state, piece.side) || areGeneralsFacing(state);
  } finally {
    state.board[from.row][from.col] = piece.id;
    state.board[to.row][to.col] = capturedId;
    piece.pos = from;
    if (capturedPiece) {
      capturedPiece.alive = savedCapturedAlive;
      capturedPiece.pos = savedCapturedPos;
    }
  }

  return illegal;
}

export function getXiangqiLegalMovesForPiece(
  state: GameStateSnapshot,
  pieceId: string,
  capturesOnly = false
): Move[] {
  const piece = state.pieces[pieceId];
  if (!piece || !piece.alive || !piece.pos) return [];

  const pseudo = getXiangqiPseudoMovesForPiece(state, pieceId, capturesOnly);
  const legal: Move[] = [];
  for (const m of pseudo) {
    if (!m.to) continue;
    if (!leavesSelfIllegal(state, piece, m.to)) {
      legal.push(m);
    }
  }
  return legal;
}

export function getAllXiangqiLegalMoves(
  state: GameStateSnapshot,
  sideOverride?: Side
): Move[] {
  if (state.winner !== null) return [];
  const side = sideOverride ?? state.currentTurn;
  if (!side) return [];

  const moves: Move[] = [];
  for (let r = 0; r < XIANGQI_ROWS; r++) {
    for (let c = 0; c < XIANGQI_COLS; c++) {
      const id = state.board[r][c];
      if (!id) continue;
      const p = state.pieces[id];
      if (p && p.alive && p.side === side) {
        moves.push(...getXiangqiLegalMovesForPiece(state, id, false));
      }
    }
  }
  return moves;
}

export function hasAnyXiangqiLegalMove(
  state: GameStateSnapshot,
  side: Side
): boolean {
  for (let r = 0; r < XIANGQI_ROWS; r++) {
    for (let c = 0; c < XIANGQI_COLS; c++) {
      const id = state.board[r][c];
      if (!id) continue;
      const p = state.pieces[id];
      if (!p || !p.alive || p.side !== side) continue;
      const pseudo = getXiangqiPseudoMovesForPiece(state, id, false);
      for (const m of pseudo) {
        if (m.to && !leavesSelfIllegal(state, p, m.to)) {
          return true;
        }
      }
    }
  }
  return false;
}

function isMoveEqual(a: Move, b: Move): boolean {
  if (a.kind !== b.kind) return false;
  if (a.from.row !== b.from.row || a.from.col !== b.from.col) return false;
  if ((a.to === undefined) !== (b.to === undefined)) return false;
  if (a.to && b.to && (a.to.row !== b.to.row || a.to.col !== b.to.col)) {
    return false;
  }
  return true;
}

export function applyXiangqiMove(
  state: GameState,
  move: Move,
  toSnapshotFn: (s: GameStateSnapshot) => GameStateSnapshot,
  recordHistory = true
): { nextState: GameState; event: GameEvent } {
  const legal = getAllXiangqiLegalMoves(state);
  const matchedMove = legal.find((m) => isMoveEqual(m, move));
  if (!matchedMove || !matchedMove.to) {
    throw new Error(
      `Illegal xiangqi move: ${move.kind} (${move.from.row},${move.from.col}) -> ${
        move.to ? `(${move.to.row},${move.to.col})` : 'none'
      }`
    );
  }

  const nextHistory = recordHistory
    ? [...state.history, toSnapshotFn(state)]
    : state.history.slice();

  const next: GameState = {
    ...toSnapshotFn(state),
    history: nextHistory,
  };

  const actorId = next.board[matchedMove.from.row][matchedMove.from.col];
  if (!actorId) throw new Error('Actor piece missing from xiangqi board');
  const actor = next.pieces[actorId];

  let capturedPiece: Piece | undefined;
  let wasHighRankCannonKill = false;
  let wasSoldierKillsGeneral = false;

  if (matchedMove.kind === 'capture') {
    const defId = next.board[matchedMove.to.row][matchedMove.to.col];
    if (!defId) throw new Error('Xiangqi capture target missing');
    const defender = next.pieces[defId];

    capturedPiece = {
      ...defender,
      pos: defender.pos ? { ...defender.pos } : null,
    };

    wasHighRankCannonKill =
      actor.type === 'cannon' &&
      (defender.type === 'chariot' ||
        defender.type === 'cannon' ||
        defender.type === 'horse');
    wasSoldierKillsGeneral =
      actor.type === 'soldier' && defender.type === 'general';

    defender.alive = false;
    defender.pos = null;
    next.capturedOrder[defender.side].push(defender.id);
    next.noProgressMoves = 0;
  } else {
    next.noProgressMoves += 1;
  }

  next.board[matchedMove.from.row][matchedMove.from.col] = null;
  next.board[matchedMove.to.row][matchedMove.to.col] = actor.id;
  actor.pos = { row: matchedMove.to.row, col: matchedMove.to.col };
  next.lastMove = {
    from: { row: matchedMove.from.row, col: matchedMove.from.col },
    to: { row: matchedMove.to.row, col: matchedMove.to.col },
  };

  const nextTurn = opposite(actor.side);
  next.currentTurn = nextTurn;
  next.currentPlayerIndex = next.currentPlayerIndex === 0 ? 1 : 0;
  next.turnNumber += 1;
  next.chainPieceId = null;
  next.chainCount = 0;

  const opponentInCheck = isInCheck(next, nextTurn);
  next.inCheckSide = opponentInCheck ? nextTurn : null;

  let wasCheckmate = false;
  let gameOver: GameEvent['gameOver'];

  const enemyGeneral = findGeneral(next, nextTurn);
  if (!enemyGeneral) {
    next.winner = actor.side;
    next.winReason = 'eliminated';
    gameOver = { winner: actor.side, reason: 'eliminated' };
  } else if (!hasAnyXiangqiLegalMove(next, nextTurn)) {
    if (opponentInCheck) {
      wasCheckmate = true;
      next.winner = actor.side;
      next.winReason = 'checkmate';
      gameOver = { winner: actor.side, reason: 'checkmate' };
    } else {
      // Stalemate (困斃) is a loss for the side with no legal moves in Xiangqi
      next.winner = actor.side;
      next.winReason = 'stalemate';
      gameOver = { winner: actor.side, reason: 'stalemate' };
    }
  } else if (next.noProgressMoves >= XIANGQI_NO_PROGRESS_LIMIT) {
    next.winner = 'draw';
    next.winReason = 'fifty_move_rule';
    gameOver = { winner: 'draw', reason: 'fifty_move_rule' };
  }

  const isHighValueCapture = Boolean(
    capturedPiece &&
      (capturedPiece.type === 'chariot' ||
        capturedPiece.type === 'cannon' ||
        capturedPiece.type === 'horse')
  );

  const isKeyMoment = Boolean(
    opponentInCheck || wasCheckmate || isHighValueCapture || gameOver
  );

  const event: GameEvent = {
    move: matchedMove,
    actorPiece: { ...actor, pos: actor.pos ? { ...actor.pos } : null },
    capturedPiece,
    wasFriendlyFire: false,
    wasFirstFlip: false,
    wasSoldierKillsGeneral,
    wasHighRankCannonKill,
    chainDepth: 0,
    isKeyMoment,
    causedCheck: opponentInCheck,
    wasCheckmate,
    gameOver,
  };

  return { nextState: next, event };
}
