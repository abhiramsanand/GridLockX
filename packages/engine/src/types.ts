export type TeamId = 'BLUE' | 'ORANGE';
export type PlayerId = 'B1' | 'B2' | 'O1' | 'O2';
export type Edge = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';
export type Orientation = 'HORIZONTAL' | 'VERTICAL';

export interface Cell {
  row: number;
  col: number;
}

/**
 * A block lies on two adjacent cell edges. `row`/`col` anchor the top-left cell
 * of the 2x2 square whose centre the block passes through, so both run 0..size-2.
 *  - HORIZONTAL: closes rows row|row+1 at columns col and col+1.
 *  - VERTICAL:   closes columns col|col+1 at rows row and row+1.
 */
export interface Block extends Cell {
  orientation: Orientation;
}

export interface PlacedBlock extends Block {
  by: PlayerId;
  team: TeamId;
}

export interface SeatConfig {
  id: PlayerId;
  team: TeamId;
  start: Cell;
  goal: Edge;
}

export interface RulesConfig {
  /** Identifies the ruleset, so later modes can coexist with stored matches. */
  mode: string;
  size: number;
  blocksPerTeam: number;
  seats: SeatConfig[];
  turnSequence: PlayerId[];
  /** See docs/RULES.md, decision D1. */
  allowBlocksBesidePawns: boolean;
}

export interface PlayerStats {
  moves: number;
  jumps: number;
  blocksPlaced: number;
  timeouts: number;
}

export interface PlayerState {
  id: PlayerId;
  team: TeamId;
  position: Cell;
  goal: Edge;
  finished: boolean;
  /** Match version at which the player finished. */
  finishedAt: number | null;
  stats: PlayerStats;
}

export type MatchStatus = 'ACTIVE' | 'COMPLETED' | 'ABANDONED';

interface ActionBase {
  playerId: PlayerId;
  /** The state version the player was looking at. */
  expectedVersion: number;
  /** Unique per attempt; makes retries idempotent. */
  actionId: string;
}
export interface MoveAction extends ActionBase {
  type: 'MOVE';
  to: Cell;
}
export interface PlaceBlockAction extends ActionBase {
  type: 'PLACE_BLOCK';
  block: Block;
}
export type GameAction = MoveAction | PlaceBlockAction;

interface EntryBase {
  /** State version produced by this entry. */
  version: number;
  actionId: string;
  playerId: PlayerId;
  /** True when the clock, not the player, chose this. */
  timeout: boolean;
  /** Players whose turns were passed automatically straight after this entry. */
  autoPassed: PlayerId[];
}
export interface MoveEntry extends EntryBase {
  type: 'MOVE';
  from: Cell;
  to: Cell;
  jump: boolean;
  finished: boolean;
}
export interface BlockEntry extends EntryBase {
  type: 'PLACE_BLOCK';
  block: Block;
}
export interface PassEntry extends EntryBase {
  type: 'PASS';
}
export type HistoryEntry = MoveEntry | BlockEntry | PassEntry;

/** Plain JSON: no undefined, no nested arrays, so Firestore can store it as is. */
export interface GameState {
  matchId: string;
  config: RulesConfig;
  players: Record<PlayerId, PlayerState>;
  blocksRemaining: Record<TeamId, number>;
  blocks: PlacedBlock[];
  turnIndex: number;
  currentPlayer: PlayerId;
  status: MatchStatus;
  winner: TeamId | null;
  /** Increments once per accepted action. */
  version: number;
  /** Kept outside `history` so a server may store history separately. */
  lastEntry: HistoryEntry | null;
  history: HistoryEntry[];
}

export type ErrorCode =
  | 'MALFORMED_ACTION'
  | 'MATCH_OVER'
  | 'DUPLICATE_ACTION'
  | 'STALE_STATE'
  | 'NOT_YOUR_TURN'
  | 'PLAYER_FINISHED'
  | 'OUT_OF_BOUNDS'
  | 'CELL_OCCUPIED'
  | 'BLOCKED_BY_WALL'
  | 'ILLEGAL_MOVE'
  | 'NO_BLOCKS_LEFT'
  | 'BLOCK_OUT_OF_BOUNDS'
  | 'BLOCK_OVERLAP'
  | 'BLOCK_CROSSING'
  | 'BLOCK_BESIDE_PAWN'
  | 'BLOCK_SEALS_PATH';

export interface RuleError {
  code: ErrorCode;
  message: string;
  /** Players affected, e.g. those whose route would be sealed. */
  players?: PlayerId[];
}

export type ActionResult =
  | { ok: true; state: GameState; entry: HistoryEntry }
  | { ok: false; error: RuleError };
