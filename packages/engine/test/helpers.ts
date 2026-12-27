import { applyAction, createMatch, type Block, type Cell, type ErrorCode, type GameAction, type GameState, type PlayerId } from '../src/index';

export const at = (row: number, col: number): Cell => ({ row, col });
export const H = (row: number, col: number): Block => ({ row, col, orientation: 'HORIZONTAL' });
export const V = (row: number, col: number): Block => ({ row, col, orientation: 'VERTICAL' });

let n = 0;
export const move = (s: GameState, to: Cell, playerId: PlayerId = s.currentPlayer): GameAction =>
  ({ type: 'MOVE', to, playerId, expectedVersion: s.version, actionId: `t${n++}` });
export const place = (s: GameState, block: Block, playerId: PlayerId = s.currentPlayer): GameAction =>
  ({ type: 'PLACE_BLOCK', block, playerId, expectedVersion: s.version, actionId: `t${n++}` });

export function play(s: GameState, a: GameAction): GameState {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
}
export function errorOf(s: GameState, a: GameAction): ErrorCode | null {
  const before = JSON.stringify(s);
  const r = applyAction(s, a);
  if (JSON.stringify(s) !== before) throw new Error('state was mutated');
  return r.ok ? null : r.error.code;
}

/** Builds a position directly. Pawns not mentioned stay on their start cells. */
export function position(opts: {
  pawns?: Partial<Record<PlayerId, Cell>>; blocks?: Block[]; turn?: PlayerId; finished?: PlayerId[];
  stock?: { BLUE?: number; ORANGE?: number };
}): GameState {
  const s = createMatch('test');
  for (const [id, c] of Object.entries(opts.pawns ?? {})) s.players[id as PlayerId].position = c;
  for (const id of opts.finished ?? []) {
    s.players[id].finished = true;
    s.players[id].finishedAt = 0;
  }
  s.blocks = (opts.blocks ?? []).map((b) => ({ ...b, by: 'B1', team: 'BLUE' }));
  Object.assign(s.blocksRemaining, opts.stock);
  if (opts.turn) {
    s.currentPlayer = opts.turn;
    s.turnIndex = s.config.turnSequence.indexOf(opts.turn);
  }
  return s;
}
