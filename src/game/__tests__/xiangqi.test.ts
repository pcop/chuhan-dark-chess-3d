import { describe, expect, it } from 'vitest';
import { chooseAIMove } from '../ai';
import {
  agreeDraw,
  applyMove,
  countAliveBySide,
  createInitialState,
  getAllLegalMoves,
  getLegalMovesForPiece,
  getSideStats,
  isInCheck,
  PIECE_CHARS,
  PIECE_RANKS,
  resignGame,
  undoMove,
} from '../rules';
import {
  AIDifficulty,
  DEFAULT_RULE_CONFIG,
  GameState,
  getBoardDimensions,
  getNoProgressLimit,
  Piece,
  PieceType,
  Side,
  XIANGQI_COLS,
  XIANGQI_NO_PROGRESS_LIMIT,
  XIANGQI_ROWS,
} from '../types';
import { areGeneralsFacing } from '../xiangqiRules';

function makeEmptyXiangqiState(currentTurn: Side = 'red'): GameState {
  const board = Array.from({ length: XIANGQI_ROWS }, () =>
    Array<string | null>(XIANGQI_COLS).fill(null)
  );
  return {
    variant: 'xiangqi',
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

function place(
  state: GameState,
  id: string,
  side: Side,
  type: PieceType,
  row: number,
  col: number
): Piece {
  const p: Piece = {
    id,
    side,
    type,
    rank: PIECE_RANKS[type],
    char: PIECE_CHARS[side][type],
    revealed: true,
    alive: true,
    pos: { row, col },
  };
  state.pieces[id] = p;
  state.board[row][col] = id;
  return p;
}

describe('Standard Xiangqi (9x10) Rules Engine', () => {
  it('initializes standard 9x10 board with all 32 revealed pieces in exact positions', () => {
    const s = createInitialState(undefined, 'xiangqi');
    expect(s.variant).toBe('xiangqi');
    expect(getBoardDimensions('xiangqi')).toEqual({ rows: 10, cols: 9 });
    expect(getBoardDimensions('dark')).toEqual({ rows: 4, cols: 8 });
    expect(getNoProgressLimit('xiangqi')).toBe(120);
    expect(getNoProgressLimit('dark')).toBe(50);

    expect(s.board.length).toBe(10);
    expect(s.board[0].length).toBe(9);
    expect(s.currentTurn).toBe('red');
    expect(s.playerSides).toEqual({ p1: 'red', p2: 'black' });
    expect(s.currentPlayerIndex).toBe(0);
    expect(s.inCheckSide).toBeNull();
    expect(s.lastMove).toBeNull();

    const all = Object.values(s.pieces);
    expect(all.length).toBe(32);
    expect(all.every((p) => p.revealed && p.alive && p.pos !== null)).toBe(true);
    expect(countAliveBySide(s)).toEqual({ red: 16, black: 16, unrevealed: 0 });

    // Verify Black pieces (row 0, 2, 3)
    expect(s.board[0]).toEqual([
      'black_chariot_0',
      'black_horse_0',
      'black_elephant_0',
      'black_advisor_0',
      'black_general_0',
      'black_advisor_1',
      'black_elephant_1',
      'black_horse_1',
      'black_chariot_1',
    ]);
    expect(s.board[2][1]).toBe('black_cannon_0');
    expect(s.board[2][7]).toBe('black_cannon_1');
    expect([0, 2, 4, 6, 8].map((c) => s.board[3][c])).toEqual([
      'black_soldier_0',
      'black_soldier_1',
      'black_soldier_2',
      'black_soldier_3',
      'black_soldier_4',
    ]);

    // Verify Red pieces (row 6, 7, 9)
    expect([0, 2, 4, 6, 8].map((c) => s.board[6][c])).toEqual([
      'red_soldier_0',
      'red_soldier_1',
      'red_soldier_2',
      'red_soldier_3',
      'red_soldier_4',
    ]);
    expect(s.board[7][1]).toBe('red_cannon_0');
    expect(s.board[7][7]).toBe('red_cannon_1');
    expect(s.board[9]).toEqual([
      'red_chariot_0',
      'red_horse_0',
      'red_elephant_0',
      'red_advisor_0',
      'red_general_0',
      'red_advisor_1',
      'red_elephant_1',
      'red_horse_1',
      'red_chariot_1',
    ]);

    // Opening position has 44 legal moves for Red in standard Xiangqi
    expect(getAllLegalMoves(s, DEFAULT_RULE_CONFIG).length).toBe(44);
    expect(getSideStats(s, 'red').soldier.alive).toBe(5);
  });

  it('enforces General & Advisor palace bounds and movement patterns', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3); // different col
    place(s, 'red_advisor_0', 'red', 'advisor', 9, 3);

    // General at (9,4): can go (8,4), (9,5); (9,3) occupied by own advisor; cannot leave palace
    const genMoves = getLegalMovesForPiece(s, 'red_general_0', DEFAULT_RULE_CONFIG);
    expect(genMoves.map((m) => m.to)).toEqual(
      expect.arrayContaining([
        { row: 8, col: 4 },
        { row: 9, col: 5 },
      ])
    );
    expect(genMoves.length).toBe(2);

    // Advisor at (9,3): only diagonal inside palace is (8,4)
    const advMoves = getLegalMovesForPiece(s, 'red_advisor_0', DEFAULT_RULE_CONFIG);
    expect(advMoves.length).toBe(1);
    expect(advMoves[0].to).toEqual({ row: 8, col: 4 });

    // Move advisor to palace center (8,4) -> 4 corners minus (9,3) if empty, here (9,4) is general not diagonal
    s.board[9][3] = null;
    s.board[8][4] = 'red_advisor_0';
    s.pieces['red_advisor_0'].pos = { row: 8, col: 4 };
    const centerAdvMoves = getLegalMovesForPiece(s, 'red_advisor_0', DEFAULT_RULE_CONFIG);
    expect(centerAdvMoves.length).toBe(4);
    expect(centerAdvMoves.every((m) => m.to!.row >= 7 && m.to!.row <= 9 && m.to!.col >= 3 && m.to!.col <= 5)).toBe(true);
  });

  it('enforces Elephant river boundary and blocked elephant eye (塞象眼)', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'red_elephant_0', 'red', 'elephant', 5, 2); // at riverbank
    // Block the eye at (6, 3)
    place(s, 'red_soldier_0', 'red', 'soldier', 6, 3);

    const moves = getLegalMovesForPiece(s, 'red_elephant_0', DEFAULT_RULE_CONFIG);
    // Cannot cross river to (3,0)/(3,4); (7,4) is blocked by eye at (6,3); only (7,0) is legal
    expect(moves.length).toBe(1);
    expect(moves[0].to).toEqual({ row: 7, col: 0 });
  });

  it('enforces Horse L-shape movement and hobbled leg (蹩馬腳)', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'red_horse_0', 'red', 'horse', 5, 4);
    // Block upward leg (4,4) and right leg (5,5)
    place(s, 'red_soldier_0', 'red', 'soldier', 4, 4);
    place(s, 'black_soldier_0', 'black', 'soldier', 5, 5);

    const moves = getLegalMovesForPiece(s, 'red_horse_0', DEFAULT_RULE_CONFIG);
    const targets = moves.map((m) => `${m.to!.row},${m.to!.col}`).sort();
    // Allowed: down-left (7,3), down-right (7,5), left-up (4,2), left-down (6,2)
    expect(targets).toEqual(['4,2', '6,2', '7,3', '7,5']);
  });

  it('enforces Chariot sliding movement and Cannon jump capture with screenPos', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'red_chariot_0', 'red', 'chariot', 4, 0);
    place(s, 'black_soldier_0', 'black', 'soldier', 4, 3);
    place(s, 'red_cannon_0', 'red', 'cannon', 7, 1);
    place(s, 'red_soldier_0', 'red', 'soldier', 5, 1); // screen
    place(s, 'black_horse_0', 'black', 'horse', 2, 1); // target behind screen
    place(s, 'black_chariot_0', 'black', 'chariot', 7, 5); // unscreened along row 7 (off general col 4)

    // Chariot stops at (4,3) capture, cannot pass through to (4,4)
    const chMoves = getLegalMovesForPiece(s, 'red_chariot_0', DEFAULT_RULE_CONFIG);
    expect(chMoves.some((m) => m.kind === 'capture' && m.to?.row === 4 && m.to?.col === 3)).toBe(true);
    expect(chMoves.some((m) => m.to?.row === 4 && m.to?.col === 4)).toBe(false);

    // Cannon: moves freely to empty squares before screen, cannot capture unscreened black_chariot_0 at (7,5),
    // CAN jump over own soldier at (5,1) to capture black_horse_0 at (2,1) with screenPos={row:5,col:1}
    const canMoves = getLegalMovesForPiece(s, 'red_cannon_0', DEFAULT_RULE_CONFIG);
    const horseCap = canMoves.find(
      (m) => m.kind === 'capture' && m.to?.row === 2 && m.to?.col === 1
    );
    expect(horseCap).toBeDefined();
    expect(horseCap?.screenPos).toEqual({ row: 5, col: 1 });
    // Cannot capture unscreened enemy at (7,5)
    expect(canMoves.some((m) => m.to?.row === 7 && m.to?.col === 5)).toBe(false);
    // Can move to empty (7,3) before enemy
    expect(canMoves.some((m) => m.kind === 'move' && m.to?.row === 7 && m.to?.col === 3)).toBe(true);
  });

  it('enforces Soldier movement before and after crossing the river (no backward)', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'red_soldier_0', 'red', 'soldier', 6, 2); // before river
    place(s, 'red_soldier_1', 'red', 'soldier', 4, 2); // crossed river
    place(s, 'red_soldier_2', 'red', 'soldier', 0, 6); // at opponent baseline

    // Before river: forward only (5,2)
    const before = getLegalMovesForPiece(s, 'red_soldier_0', DEFAULT_RULE_CONFIG);
    expect(before.map((m) => m.to)).toEqual([{ row: 5, col: 2 }]);

    // After river: forward (3,2), left (4,1), right (4,3), NO backward (5,2)
    const after = getLegalMovesForPiece(s, 'red_soldier_1', DEFAULT_RULE_CONFIG);
    expect(after.map((m) => `${m.to!.row},${m.to!.col}`).sort()).toEqual([
      '3,2',
      '4,1',
      '4,3',
    ]);

    // At baseline row 0: only left and right
    const baseline = getLegalMovesForPiece(s, 'red_soldier_2', DEFAULT_RULE_CONFIG);
    expect(baseline.map((m) => `${m.to!.row},${m.to!.col}`).sort()).toEqual([
      '0,5',
      '0,7',
    ]);
  });

  it('forbids Flying General (王不見王) both by moving general and by uncovering blocker', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 4);
    place(s, 'red_chariot_0', 'red', 'chariot', 5, 4); // sole piece between generals

    expect(areGeneralsFacing(s)).toBe(false);

    // Chariot cannot leave col 4 because doing so exposes facing generals
    const chMoves = getLegalMovesForPiece(s, 'red_chariot_0', DEFAULT_RULE_CONFIG);
    expect(chMoves.every((m) => m.to!.col === 4)).toBe(true);
    expect(chMoves.length).toBeGreaterThan(0);

    // Also test moving general directly into facing column
    const s2 = makeEmptyXiangqiState('red');
    place(s2, 'red_general_0', 'red', 'general', 9, 3);
    place(s2, 'black_general_0', 'black', 'general', 0, 4);
    const genMoves = getLegalMovesForPiece(s2, 'red_general_0', DEFAULT_RULE_CONFIG);
    expect(genMoves.some((m) => m.to?.col === 4)).toBe(false);
  });

  it('forbids moving into check (禁送將) and forces resolving existing check', () => {
    const s = makeEmptyXiangqiState('red');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'black_chariot_0', 'black', 'chariot', 4, 4); // checking red general along col 4
    place(s, 'red_chariot_0', 'red', 'chariot', 6, 0); // can block at (6,4)
    place(s, 'red_soldier_0', 'red', 'soldier', 6, 8); // useless piece

    expect(isInCheck(s, 'red')).toBe(true);

    // Soldier cannot resolve check -> 0 legal moves
    expect(getLegalMovesForPiece(s, 'red_soldier_0', DEFAULT_RULE_CONFIG)).toEqual([]);

    // Red chariot can ONLY block at (6,4)
    const chMoves = getLegalMovesForPiece(s, 'red_chariot_0', DEFAULT_RULE_CONFIG);
    expect(chMoves.length).toBe(1);
    expect(chMoves[0].to).toEqual({ row: 6, col: 4 });

    // Red general can step off col 4 to (9,5), NOT (9,3) because black general is on col 3!
    const genMoves = getLegalMovesForPiece(s, 'red_general_0', DEFAULT_RULE_CONFIG);
    expect(genMoves.length).toBe(1);
    expect(genMoves[0].to).toEqual({ row: 9, col: 5 });
  });

  it('detects check, checkmate (絕殺), stalemate (困斃), 120-move draw, resign, agreeDraw and undo', () => {
    // 1. Check and Checkmate (白臉將雙車殺 / 重炮殺)
    const s = makeEmptyXiangqiState('red');
    place(s, 'black_general_0', 'black', 'general', 0, 4);
    place(s, 'red_general_0', 'red', 'general', 9, 4); // controls col 4 via flying general
    place(s, 'red_chariot_0', 'red', 'chariot', 1, 0); // controls row 1
    place(s, 'red_chariot_1', 'red', 'chariot', 2, 1); // will move to (0,1) for checkmate!

    // Note: keep a blocker on col 4 until needed? No, red_general_0 at (9,4) and black_general_0 at (0,4)
    // would be facing! Put red_general_0 at (9,3) and red_chariot_0 at (1,0), plus black advisor blocking escape.
    const mateState = makeEmptyXiangqiState('red');
    place(mateState, 'black_general_0', 'black', 'general', 0, 4);
    place(mateState, 'red_general_0', 'red', 'general', 9, 3);
    place(mateState, 'red_chariot_0', 'red', 'chariot', 1, 2); // seals row 1
    place(mateState, 'red_chariot_1', 'red', 'chariot', 3, 0); // delivers checkmate at (0,0)

    const { nextState: mated, event: mateEvent } = applyMove(
      mateState,
      { kind: 'move', from: { row: 3, col: 0 }, to: { row: 0, col: 0 } },
      DEFAULT_RULE_CONFIG
    );
    expect(mateEvent.causedCheck).toBe(true);
    expect(mateEvent.wasCheckmate).toBe(true);
    expect(mateEvent.isKeyMoment).toBe(true);
    expect(mated.inCheckSide).toBe('black');
    expect(mated.winner).toBe('red');
    expect(mated.winReason).toBe('checkmate');
    expect(mated.lastMove).toEqual({ from: { row: 3, col: 0 }, to: { row: 0, col: 0 } });

    // Undo restores pre-mate state cleanly
    const undone = undoMove(mated, 'pvp');
    expect(undone?.winner).toBeNull();
    expect(undone?.inCheckSide).toBeNull();
    expect(undone?.pieces['red_chariot_1'].pos).toEqual({ row: 3, col: 0 });

    // 2. Stalemate (困斃): Black is NOT in check, but has 0 legal moves -> Red wins with reason 'stalemate'
    const staleState = makeEmptyXiangqiState('red');
    place(staleState, 'black_general_0', 'black', 'general', 0, 3);
    place(staleState, 'red_general_0', 'red', 'general', 9, 4); // controls col 4 (black can't step to (0,4))
    place(staleState, 'red_chariot_0', 'red', 'chariot', 2, 0); // moving to (1,0) seals row 1 without checking (0,3)

    const { nextState: staled, event: staleEvent } = applyMove(
      staleState,
      { kind: 'move', from: { row: 2, col: 0 }, to: { row: 1, col: 0 } },
      DEFAULT_RULE_CONFIG
    );
    expect(staleEvent.causedCheck).toBe(false);
    expect(staleEvent.wasCheckmate).toBe(false);
    expect(staled.inCheckSide).toBeNull();
    expect(staled.winner).toBe('red');
    expect(staled.winReason).toBe('stalemate');

    // 3. 120-move no-progress draw
    const drawState = makeEmptyXiangqiState('red');
    place(drawState, 'red_general_0', 'red', 'general', 9, 4);
    place(drawState, 'black_general_0', 'black', 'general', 0, 3);
    drawState.noProgressMoves = XIANGQI_NO_PROGRESS_LIMIT - 1;
    const { nextState: drawn } = applyMove(
      drawState,
      { kind: 'move', from: { row: 9, col: 4 }, to: { row: 9, col: 5 } },
      DEFAULT_RULE_CONFIG
    );
    expect(drawn.winner).toBe('draw');
    expect(drawn.winReason).toBe('fifty_move_rule');

    // 4. Resign & Agree draw
    const s3 = createInitialState(undefined, 'xiangqi');
    expect(resignGame(s3, 'red').winner).toBe('black');
    expect(agreeDraw(s3).winner).toBe('draw');

    // 5. PvE undo restores back to human (playerIndex 0)
    const afterRed = applyMove(
      s3,
      { kind: 'move', from: { row: 6, col: 2 }, to: { row: 5, col: 2 } },
      DEFAULT_RULE_CONFIG
    ).nextState;
    const afterBlack = applyMove(
      afterRed,
      { kind: 'move', from: { row: 3, col: 2 }, to: { row: 4, col: 2 } },
      DEFAULT_RULE_CONFIG
    ).nextState;
    const pveUndone = undoMove(afterBlack, 'pve');
    expect(pveUndone?.currentPlayerIndex).toBe(0);
    expect(pveUndone?.currentTurn).toBe('red');
    expect(pveUndone?.pieces['red_soldier_1'].pos).toEqual({ row: 6, col: 2 });
    expect(pveUndone?.pieces['black_soldier_1'].pos).toEqual({ row: 3, col: 2 });
  });

  it('accurately detects horse (respecting leg), cannon (1 screen only), and soldier checks', () => {
    // Horse check & hobbled leg
    const sHorse = makeEmptyXiangqiState('red');
    place(sHorse, 'red_general_0', 'red', 'general', 9, 4);
    place(sHorse, 'black_general_0', 'black', 'general', 0, 3);
    place(sHorse, 'black_horse_0', 'black', 'horse', 7, 5); // horse leg toward (9,4) is (8,5)
    expect(isInCheck(sHorse, 'red')).toBe(true);

    // Place blocker on (8,5) -> horse is hobbled, no longer check!
    place(sHorse, 'red_advisor_0', 'red', 'advisor', 8, 5);
    expect(isInCheck(sHorse, 'red')).toBe(false);

    // Cannon check: 0 screens = false, 1 screen = true, 2 screens = false
    const sCan = makeEmptyXiangqiState('red');
    place(sCan, 'red_general_0', 'red', 'general', 9, 4);
    place(sCan, 'black_general_0', 'black', 'general', 0, 3);
    place(sCan, 'black_cannon_0', 'black', 'cannon', 4, 4);
    expect(isInCheck(sCan, 'red')).toBe(false);
    place(sCan, 'red_soldier_0', 'red', 'soldier', 6, 4);
    expect(isInCheck(sCan, 'red')).toBe(true);
    place(sCan, 'red_soldier_1', 'red', 'soldier', 7, 4);
    expect(isInCheck(sCan, 'red')).toBe(false);

    // Crossed-river soldier sideways check
    const sSol = makeEmptyXiangqiState('red');
    place(sSol, 'red_general_0', 'red', 'general', 8, 4);
    place(sSol, 'black_general_0', 'black', 'general', 0, 3);
    place(sSol, 'black_soldier_0', 'black', 'soldier', 8, 5);
    expect(isInCheck(sSol, 'red')).toBe(true);
  });
});

describe('Standard Xiangqi (9x10) AI', () => {
  it('all three AI difficulties return legal moves quickly (< 250ms per move)', () => {
    const diffs: AIDifficulty[] = ['easy', 'normal', 'hard'];
    for (const d of diffs) {
      let s = createInitialState(undefined, 'xiangqi');
      for (let ply = 0; ply < 4; ply++) {
        if (s.winner !== null) break;
        const legal = getAllLegalMoves(s, DEFAULT_RULE_CONFIG);
        const t0 = performance.now();
        const move = chooseAIMove(s, d, DEFAULT_RULE_CONFIG);
        const elapsed = performance.now() - t0;

        expect(elapsed).toBeLessThan(250);
        expect(
          legal.some(
            (m) =>
              m.kind === move.kind &&
              m.from.row === move.from.row &&
              m.from.col === move.from.col &&
              m.to?.row === move.to?.row &&
              m.to?.col === move.to?.col
          )
        ).toBe(true);
        s = applyMove(s, move, DEFAULT_RULE_CONFIG).nextState;
      }
    }
  });

  it('hard and normal AI find immediate checkmate-in-1', () => {
    const s = makeEmptyXiangqiState('black');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'red_soldier_0', 'red', 'soldier', 6, 0); // prevents stalemate so only checkmate wins in 1
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'black_chariot_0', 'black', 'chariot', 8, 1); // seals row 8
    place(s, 'black_chariot_1', 'black', 'chariot', 6, 8); // (9,8) is instant checkmate!

    for (const diff of ['normal', 'hard'] as AIDifficulty[]) {
      const move = chooseAIMove(s, diff, DEFAULT_RULE_CONFIG);
      const { nextState } = applyMove(s, move, DEFAULT_RULE_CONFIG);
      expect(nextState.winner).toBe('black');
      expect(nextState.winReason).toBe('checkmate');
    }
  });

  it('hard AI captures an undefended enemy chariot eagerly', () => {
    const s = makeEmptyXiangqiState('black');
    place(s, 'red_general_0', 'red', 'general', 9, 4);
    place(s, 'black_general_0', 'black', 'general', 0, 3);
    place(s, 'black_chariot_0', 'black', 'chariot', 4, 2);
    place(s, 'red_chariot_0', 'red', 'chariot', 4, 7); // undefended free chariot!
    place(s, 'red_soldier_0', 'red', 'soldier', 6, 0);

    const move = chooseAIMove(s, 'hard', DEFAULT_RULE_CONFIG);
    expect(move.kind).toBe('capture');
    expect(move.from).toEqual({ row: 4, col: 2 });
    expect(move.to).toEqual({ row: 4, col: 7 });
  });
});
