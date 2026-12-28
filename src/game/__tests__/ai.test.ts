import { describe, expect, it } from 'vitest';
import { chooseAIMove } from '../ai';
import {
  applyMove,
  createInitialState,
  getAllLegalMoves,
  PIECE_CHARS,
  PIECE_RANKS,
} from '../rules';
import {
  AIDifficulty,
  BOARD_COLS,
  BOARD_ROWS,
  DEFAULT_RULE_CONFIG,
  GameState,
  PieceType,
  RuleConfig,
  Side,
} from '../types';

function makeEmptyState(currentTurn: Side = 'black'): GameState {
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
    turnNumber: 10,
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

function add(
  s: GameState,
  id: string,
  side: Side,
  type: PieceType,
  r: number,
  c: number,
  revealed = true
) {
  s.pieces[id] = {
    id,
    side,
    type,
    rank: PIECE_RANKS[type],
    char: PIECE_CHARS[side][type],
    revealed,
    alive: true,
    pos: { row: r, col: c },
  };
  s.board[r][c] = id;
}

describe('Dark Chess AI', () => {
  it('all three AI difficulties always return a legal move on opening and midgame boards', () => {
    const diffs: AIDifficulty[] = ['easy', 'normal', 'hard'];
    const rules: RuleConfig = {
      cannonCaptureFaceDown: true,
      allowChainCapture: true,
      allowPvpUndo: true,
      autoRotatePvpCamera: false,
    };

    for (const d of diffs) {
      let s = createInitialState(777);
      // Do initial flip so sides are established
      s = applyMove(s, { kind: 'flip', from: { row: 0, col: 0 } }, rules).nextState;

      for (let i = 0; i < 6; i++) {
        if (s.winner !== null) break;
        const legal = getAllLegalMoves(s, rules);
        const move = chooseAIMove(s, d, rules);
        expect(legal.some((m) => m.kind === move.kind && m.from.row === move.from.row && m.from.col === move.from.col)).toBe(true);
        s = applyMove(s, move, rules).nextState;
      }
    }
  });

  it('hard AI eagerly captures enemy general with soldier when available', () => {
    const s = makeEmptyState('black');
    add(s, 'bs', 'black', 'soldier', 1, 2);
    add(s, 'rg', 'red', 'general', 1, 3);
    add(s, 'rs', 'red', 'soldier', 3, 7);

    const move = chooseAIMove(s, 'hard', DEFAULT_RULE_CONFIG);
    expect(move.kind).toBe('capture');
    expect(move.from).toEqual({ row: 1, col: 2 });
    expect(move.to).toEqual({ row: 1, col: 3 });
  });

  it('hard AI handles mid-chain capture decisions cleanly', () => {
    const rules: RuleConfig = { ...DEFAULT_RULE_CONFIG, allowChainCapture: true };
    const s = makeEmptyState('black');
    add(s, 'bc', 'black', 'chariot', 1, 1);
    add(s, 'rs1', 'red', 'soldier', 1, 2);
    add(s, 'rg', 'red', 'general', 3, 7);
    s.chainPieceId = 'bc';
    s.chainCount = 1;

    const move = chooseAIMove(s, 'hard', rules);
    expect(move.kind === 'capture' || move.kind === 'end_chain').toBe(true);
    // Free soldier capture should be taken
    expect(move.kind).toBe('capture');
    expect(move.to).toEqual({ row: 1, col: 2 });
  });
});
