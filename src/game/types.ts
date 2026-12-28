export type Side = 'red' | 'black';

export type GameVariant = 'dark' | 'xiangqi';

export type PieceType =
  | 'general'
  | 'advisor'
  | 'elephant'
  | 'chariot'
  | 'horse'
  | 'cannon'
  | 'soldier';

export interface BoardCoord {
  row: number; // 0..3 (dark) or 0..9 (xiangqi)
  col: number; // 0..7 (dark) or 0..8 (xiangqi)
}

export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
  rank: number; // 1..7
  char: string; // Traditional Chinese piece char
  revealed: boolean;
  alive: boolean;
  pos: BoardCoord | null;
}

export type GameMode = 'pvp' | 'pve';
export type AIDifficulty = 'easy' | 'normal' | 'hard';
export type TerrainTheme = 'valley' | 'chibi' | 'snow';

export interface RuleConfig {
  cannonCaptureFaceDown: boolean;
  allowChainCapture: boolean;
  allowPvpUndo: boolean;
  autoRotatePvpCamera: boolean;
}

export type MoveKind = 'flip' | 'move' | 'capture' | 'end_chain';

export interface Move {
  kind: MoveKind;
  from: BoardCoord;
  to?: BoardCoord;
  screenPos?: BoardCoord;
  isBlindCannon?: boolean;
}

export type WinReason =
  | 'eliminated'
  | 'no_moves'
  | 'fifty_move_rule'
  | 'resigned'
  | 'draw_agreed'
  | 'checkmate'
  | 'stalemate';

export interface GameEvent {
  move: Move;
  actorPiece: Piece;
  capturedPiece?: Piece;
  wasFriendlyFire: boolean;
  wasFirstFlip: boolean;
  wasSoldierKillsGeneral: boolean;
  wasHighRankCannonKill: boolean;
  chainDepth: number;
  isKeyMoment: boolean;
  causedCheck?: boolean;
  wasCheckmate?: boolean;
  gameOver?: {
    winner: Side | 'draw';
    reason: WinReason;
  };
}

export interface GameStateSnapshot {
  variant: GameVariant;
  board: (string | null)[][];
  pieces: Record<string, Piece>;
  currentTurn: Side | null;
  playerSides: { p1: Side | null; p2: Side | null };
  currentPlayerIndex: 0 | 1;
  turnNumber: number;
  noProgressMoves: number;
  chainPieceId: string | null;
  chainCount: number;
  capturedOrder: { red: string[]; black: string[] };
  inCheckSide: Side | null;
  lastMove: { from: BoardCoord; to: BoardCoord } | null;
  winner: Side | 'draw' | null;
  winReason: WinReason | null;
}

export interface GameState extends GameStateSnapshot {
  history: GameStateSnapshot[];
}

export const BOARD_ROWS = 4;
export const BOARD_COLS = 8;
export const FIFTY_MOVE_LIMIT = 50;

export const XIANGQI_ROWS = 10;
export const XIANGQI_COLS = 9;
export const XIANGQI_NO_PROGRESS_LIMIT = 120;

export function getBoardDimensions(variant: GameVariant): {
  rows: number;
  cols: number;
} {
  return variant === 'xiangqi'
    ? { rows: XIANGQI_ROWS, cols: XIANGQI_COLS }
    : { rows: BOARD_ROWS, cols: BOARD_COLS };
}

export function getNoProgressLimit(variant: GameVariant): number {
  return variant === 'xiangqi' ? XIANGQI_NO_PROGRESS_LIMIT : FIFTY_MOVE_LIMIT;
}

export const DEFAULT_RULE_CONFIG: RuleConfig = {
  cannonCaptureFaceDown: false,
  allowChainCapture: false,
  allowPvpUndo: true,
  autoRotatePvpCamera: false,
};
