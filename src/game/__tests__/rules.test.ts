import { describe, expect, it } from 'vitest';
import {
  applyMove,
  canCapture,
  createInitialState,
  getAllLegalMoves,
  getLegalMovesForPiece,
  PIECE_CHARS,
  PIECE_RANKS,
  undoMove,
} from '../rules';
import {
  BOARD_COLS,
  BOARD_ROWS,
  DEFAULT_RULE_CONFIG,
  FIFTY_MOVE_LIMIT,
  GameState,
  Piece,
  PieceType,
  RuleConfig,
  Side,
} from '../types';

function makeEmptyState(currentTurn: Side = 'red'): GameState {
  const board = Array.from({ length: BOARD_ROWS }, () =>
    Array<string | null>(BOARD_COLS).fill(null)
  );
  return {
    variant: 'dark',
    board,
    pieces: {},
    currentTurn,
    playerSides: { p1: 'red', p2: 'black' },
    currentPlayerIndex: currentTurn === 'red' ? 0 : 1,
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

function placePiece(
  state: GameState,
  id: string,
  side: Side,
  type: PieceType,
  row: number,
  col: number,
  revealed = true
): Piece {
  const p: Piece = {
    id,
    side,
    type,
    rank: PIECE_RANKS[type],
    char: PIECE_CHARS[side][type],
    revealed,
    alive: true,
    pos: { row, col },
  };
  state.pieces[id] = p;
  state.board[row][col] = id;
  return p;
}

describe('Dark Chess Rules Engine', () => {
  it('initializes 32 face-down pieces (16 red, 16 black) on 4x8 board', () => {
    const s = createInitialState(42);
    const all = Object.values(s.pieces);
    expect(all.length).toBe(32);
    expect(all.filter((p) => p.side === 'red').length).toBe(16);
    expect(all.filter((p) => p.side === 'black').length).toBe(16);
    expect(all.every((p) => !p.revealed && p.alive && p.pos !== null)).toBe(true);
    expect(s.currentTurn).toBeNull();
  });

  it('first flip assigns sides and switches turn to opponent', () => {
    const s = createInitialState(123);
    const firstId = s.board[0][0]!;
    const firstSide = s.pieces[firstId].side;
    const { nextState, event } = applyMove(
      s,
      { kind: 'flip', from: { row: 0, col: 0 } },
      DEFAULT_RULE_CONFIG
    );
    expect(event.wasFirstFlip).toBe(true);
    expect(nextState.playerSides.p1).toBe(firstSide);
    expect(nextState.playerSides.p2).toBe(firstSide === 'red' ? 'black' : 'red');
    expect(nextState.currentTurn).toBe(nextState.playerSides.p2);
    expect(nextState.currentPlayerIndex).toBe(1);
    expect(nextState.pieces[firstId].revealed).toBe(true);
  });

  it('enforces full capture hierarchy including soldier beats general and general cannot beat soldier', () => {
    const s = makeEmptyState('red');
    const rGen = placePiece(s, 'rg', 'red', 'general', 0, 0);
    const rAdv = placePiece(s, 'ra', 'red', 'advisor', 0, 1);
    const rEle = placePiece(s, 're', 'red', 'elephant', 0, 2);
    const rCha = placePiece(s, 'rc', 'red', 'chariot', 0, 3);
    const rHor = placePiece(s, 'rh', 'red', 'horse', 0, 4);
    const rCan = placePiece(s, 'rn', 'red', 'cannon', 0, 5);
    const rSol = placePiece(s, 'rs', 'red', 'soldier', 0, 6);

    const bGen = placePiece(s, 'bg', 'black', 'general', 1, 0);
    const bAdv = placePiece(s, 'ba', 'black', 'advisor', 1, 1);
    const bSol = placePiece(s, 'bs', 'black', 'soldier', 1, 6);

    expect(canCapture(rSol, bGen)).toBe(true);
    expect(canCapture(rGen, bSol)).toBe(false);
    expect(canCapture(rGen, bGen)).toBe(true);
    expect(canCapture(rGen, bAdv)).toBe(true);
    expect(canCapture(rAdv, bGen)).toBe(false);
    expect(canCapture(rAdv, bAdv)).toBe(true);
    expect(canCapture(rEle, bAdv)).toBe(false);
    expect(canCapture(rCha, bSol)).toBe(true);
    expect(canCapture(rHor, bSol)).toBe(true);
    // Cannon never uses adjacent non-jump capture
    expect(canCapture(rCan, bSol)).toBe(false);
    expect(canCapture(rCan, bGen)).toBe(false);
  });

  it('cannon jumps over exactly one screen piece (revealed or hidden) to capture any revealed enemy', () => {
    const s = makeEmptyState('red');
    placePiece(s, 'rc', 'red', 'cannon', 1, 0);
    // Adjacent enemy cannot be captured directly
    placePiece(s, 'bs_adj', 'black', 'soldier', 1, 1);
    // Target behind bs_adj screen
    placePiece(s, 'bg_far', 'black', 'general', 1, 4);
    // Another target behind hidden screen vertically
    placePiece(s, 'hidden_screen', 'red', 'soldier', 2, 0, false);
    placePiece(s, 'ba_vert', 'black', 'advisor', 3, 0);

    const moves = getLegalMovesForPiece(s, 'rc', DEFAULT_RULE_CONFIG);
    const caps = moves.filter((m) => m.kind === 'capture');
    expect(caps.length).toBe(2);
    expect(caps.some((m) => m.to?.row === 1 && m.to?.col === 4 && m.screenPos?.col === 1)).toBe(true);
    expect(caps.some((m) => m.to?.row === 3 && m.to?.col === 0 && m.screenPos?.row === 2)).toBe(true);
  });

  it('blind cannon allows capturing face-down pieces and triggers friendly fire on own piece', () => {
    const rules: RuleConfig = { ...DEFAULT_RULE_CONFIG, cannonCaptureFaceDown: true };
    const s = makeEmptyState('red');
    placePiece(s, 'rc', 'red', 'cannon', 0, 0);
    placePiece(s, 'screen', 'black', 'soldier', 0, 1, false);
    placePiece(s, 'hidden_friend', 'red', 'general', 0, 2, false);

    const moves = getLegalMovesForPiece(s, 'rc', rules);
    const blindCap = moves.find((m) => m.kind === 'capture' && m.to?.col === 2);
    expect(blindCap?.isBlindCannon).toBe(true);

    const { nextState, event } = applyMove(s, blindCap!, rules);
    expect(event.wasFriendlyFire).toBe(true);
    expect(event.isKeyMoment).toBe(true);
    expect(nextState.pieces['hidden_friend'].alive).toBe(false);
    expect(nextState.pieces['hidden_friend'].revealed).toBe(true);
    // Should NOT enter chain capture after friendly fire
    expect(nextState.chainPieceId).toBeNull();
  });

  it('chain capture restricts next moves to follow-up captures or end_chain', () => {
    const rules: RuleConfig = { ...DEFAULT_RULE_CONFIG, allowChainCapture: true };
    const s = makeEmptyState('red');
    placePiece(s, 'rg', 'red', 'chariot', 1, 1);
    placePiece(s, 'bs1', 'black', 'soldier', 1, 2);
    placePiece(s, 'bs2', 'black', 'soldier', 1, 3);
    placePiece(s, 'bg', 'black', 'general', 3, 7); // keep black alive so game doesn't end

    const { nextState, event } = applyMove(
      s,
      { kind: 'capture', from: { row: 1, col: 1 }, to: { row: 1, col: 2 } },
      rules
    );
    expect(event.chainDepth).toBe(1);
    expect(nextState.chainPieceId).toBe('rg');
    expect(nextState.currentTurn).toBe('red');

    const chainMoves = getAllLegalMoves(nextState, rules);
    expect(chainMoves.some((m) => m.kind === 'capture' && m.to?.col === 3)).toBe(true);
    expect(chainMoves.some((m) => m.kind === 'end_chain')).toBe(true);
    expect(chainMoves.every((m) => m.kind === 'capture' || m.kind === 'end_chain')).toBe(true);

    // Ending chain manually passes turn to black
    const endMove = chainMoves.find((m) => m.kind === 'end_chain')!;
    const afterEnd = applyMove(nextState, endMove, rules).nextState;
    expect(afterEnd.chainPieceId).toBeNull();
    expect(afterEnd.currentTurn).toBe('black');
  });

  it('triggers 50-move no-progress draw cleanly', () => {
    const s = makeEmptyState('red');
    placePiece(s, 'rs', 'red', 'soldier', 0, 0);
    placePiece(s, 'bs', 'black', 'soldier', 3, 7);
    s.noProgressMoves = FIFTY_MOVE_LIMIT - 1;

    const { nextState, event } = applyMove(
      s,
      { kind: 'move', from: { row: 0, col: 0 }, to: { row: 0, col: 1 } },
      DEFAULT_RULE_CONFIG
    );
    expect(nextState.winner).toBe('draw');
    expect(nextState.winReason).toBe('fifty_move_rule');
    expect(event.gameOver?.reason).toBe('fifty_move_rule');
  });

  it('detects elimination and supports PvE / PvP undo accurately', () => {
    const s = makeEmptyState('red');
    placePiece(s, 'rs', 'red', 'soldier', 1, 1);
    placePiece(s, 'bg', 'black', 'general', 1, 2);

    const { nextState } = applyMove(
      s,
      { kind: 'capture', from: { row: 1, col: 1 }, to: { row: 1, col: 2 } },
      DEFAULT_RULE_CONFIG
    );
    expect(nextState.winner).toBe('red');
    expect(nextState.winReason).toBe('eliminated');

    // Undo in PvP pops 1 turn
    const pvpUndone = undoMove(nextState, 'pvp');
    expect(pvpUndone?.winner).toBeNull();
    expect(pvpUndone?.pieces['bg'].alive).toBe(true);

    // Undo in PvE pops back to human turn (playerIndex === 0)
    const s2 = makeEmptyState('red');
    placePiece(s2, 'rs', 'red', 'soldier', 0, 0);
    placePiece(s2, 'bs', 'black', 'soldier', 3, 7);
    const afterP1 = applyMove(s2, { kind: 'move', from: { row: 0, col: 0 }, to: { row: 0, col: 1 } }, DEFAULT_RULE_CONFIG).nextState;
    const afterP2 = applyMove(afterP1, { kind: 'move', from: { row: 3, col: 7 }, to: { row: 3, col: 6 } }, DEFAULT_RULE_CONFIG).nextState;
    const pveUndone = undoMove(afterP2, 'pve');
    expect(pveUndone?.currentPlayerIndex).toBe(0);
    expect(pveUndone?.pieces['rs'].pos).toEqual({ row: 0, col: 0 });
    expect(pveUndone?.pieces['bs'].pos).toEqual({ row: 3, col: 7 });
  });
});
