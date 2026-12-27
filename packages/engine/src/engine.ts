import { hasLegalBlock, validateBlock } from './blocks';
import { isGoal, sameCell } from './board';
import { PLAYER_IDS } from './config';
import { explainIllegalMove, legalMoves, wallsOf } from './movement';
import { distanceAt, distancesToEdge } from './paths';
import type {
  ActionResult, Block, Cell, ErrorCode, GameAction, GameState, HistoryEntry, PlayerId, PlayerState, TeamId,
} from './types';

const fail = (code: ErrorCode, message: string): ActionResult => ({ ok: false, error: { code, message } });

const isCell = (v: unknown): v is Cell => {
  const c = v as Cell | null;
  return typeof c === 'object' && c !== null && Number.isInteger(c.row) && Number.isInteger(c.col);
};

/**
 * Narrows untrusted input to an action, copying only known fields. Returns null if malformed.
 */
export function parseAction(input: unknown): GameAction | null {
  if (typeof input !== 'object' || input === null) return null;
  const a = input as Record<string, unknown>;
  if (!PLAYER_IDS.includes(a.playerId as PlayerId)) return null;
  if (!Number.isInteger(a.expectedVersion)) return null;
  if (typeof a.actionId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(a.actionId)) return null;
  const base = {
    playerId: a.playerId as PlayerId,
    expectedVersion: a.expectedVersion as number,
    actionId: a.actionId,
  };
  if (a.type === 'MOVE' && isCell(a.to)) {
    return { ...base, type: 'MOVE', to: { row: a.to.row, col: a.to.col } };
  }
  if (a.type === 'PLACE_BLOCK' && isCell(a.block)) {
    const { row, col, orientation } = a.block as Block;
    if (orientation !== 'HORIZONTAL' && orientation !== 'VERTICAL') return null;
    return { ...base, type: 'PLACE_BLOCK', block: { row, col, orientation } };
  }
  return null;
}

/** The single entry point for player actions. Never mutates `state`. */
export function applyAction(state: GameState, input: GameAction): ActionResult {
  const action = parseAction(input);
  if (!action) return fail('MALFORMED_ACTION', 'That action is not valid.');
  const blocked = checkTurn(state, action.playerId, action.expectedVersion, action.actionId);
  if (blocked) return blocked;

  const player = state.players[action.playerId];
  if (action.type === 'MOVE') {
    if (player.finished) return fail('PLAYER_FINISHED', 'You have arrived. Place a block to help your teammate.');
    const move = legalMoves(state, player.id).find((m) => sameCell(m.to, action.to));
    if (!move) return { ok: false, error: explainIllegalMove(state, player.id, action.to) };
    return commitMove(state, player, move.to, move.jump, action.actionId, false);
  }

  if (state.blocksRemaining[player.team] <= 0) return fail('NO_BLOCKS_LEFT', 'Your team has no blocks left.');
  const error = validateBlock(state, action.block);
  if (error) return { ok: false, error };
  return commit(
    {
      ...state,
      blocks: [...state.blocks, { ...action.block, by: player.id, team: player.team }],
      blocksRemaining: { ...state.blocksRemaining, [player.team]: state.blocksRemaining[player.team] - 1 },
      players: withPlayer(state, {
        ...player,
        stats: { ...player.stats, blocksPlaced: player.stats.blocksPlaced + 1 },
      }),
    },
    { ...entryBase(state, player.id, action.actionId, false), type: 'PLACE_BLOCK', block: action.block },
  );
}

/**
 * Resolves an expired turn. Not a GameAction on purpose: only a trusted host (the server,
 * or the offline controller) may call it. A travelling player takes their shortest-path
 * step; a finished player, or one who cannot move, passes.
 */
export function resolveTimeout(
  state: GameState, playerId: PlayerId, expectedVersion: number, actionId: string,
): ActionResult {
  const blocked = checkTurn(state, playerId, expectedVersion, actionId);
  if (blocked) return blocked;
  const current = state.players[playerId];
  const player = { ...current, stats: { ...current.stats, timeouts: current.stats.timeouts + 1 } };
  const move = bestStep(state, playerId);
  if (move) return commitMove(state, player, move.to, move.jump, actionId, true);
  return commit(
    { ...state, players: withPlayer(state, player) },
    { ...entryBase(state, playerId, actionId, true), type: 'PASS' },
  );
}

/** The legal move that ends closest to the player's destination edge, if any. */
export function bestStep(state: GameState, id: PlayerId) {
  const size = state.config.size;
  const walls = wallsOf(state);
  const dist = distancesToEdge(walls, size, state.players[id].goal);
  const moves = legalMoves(state, id, walls);
  return moves.reduce<(typeof moves)[number] | null>(
    (best, m) => (!best || distanceAt(dist, size, m.to) < distanceAt(dist, size, best.to) ? m : best),
    null,
  );
}

/** Ends a match without a winner, e.g. when everyone has gone. */
export const abandonMatch = (state: GameState): GameState =>
  state.status === 'ACTIVE' ? { ...state, status: 'ABANDONED', version: state.version + 1 } : state;

function checkTurn(state: GameState, id: PlayerId, expectedVersion: number, actionId: string): ActionResult | null {
  if (state.lastEntry?.actionId === actionId || state.history.some((h) => h.actionId === actionId)) {
    return fail('DUPLICATE_ACTION', 'That action was already played.');
  }
  if (state.status !== 'ACTIVE') return fail('MATCH_OVER', 'The match is over.');
  if (expectedVersion !== state.version) return fail('STALE_STATE', 'The board has changed. Try again.');
  if (state.currentPlayer !== id) return fail('NOT_YOUR_TURN', 'It is not your turn.');
  return null;
}

const entryBase = (state: GameState, playerId: PlayerId, actionId: string, timeout: boolean) => ({
  version: state.version + 1,
  actionId,
  playerId,
  timeout,
  autoPassed: [] as PlayerId[],
});

const withPlayer = (state: GameState, p: PlayerState) => ({ ...state.players, [p.id]: p });

function commitMove(
  state: GameState, player: PlayerState, to: Cell, jump: boolean, actionId: string, timeout: boolean,
): ActionResult {
  const finished = isGoal(to, player.goal, state.config.size);
  const moved: PlayerState = {
    ...player,
    position: to,
    finished,
    finishedAt: finished ? state.version + 1 : null,
    stats: { ...player.stats, moves: player.stats.moves + 1, jumps: player.stats.jumps + (jump ? 1 : 0) },
  };
  return commit(
    { ...state, players: withPlayer(state, moved) },
    { ...entryBase(state, player.id, actionId, timeout), type: 'MOVE', from: player.position, to, jump, finished },
  );
}

/** Bumps the version, settles victory, and hands the turn to the next player able to act. */
function commit(acted: GameState, entry: HistoryEntry): ActionResult {
  let next: GameState = { ...acted, version: entry.version };
  const team = next.players[entry.playerId].team;
  if (teamFinished(next, team)) {
    next = { ...next, status: 'COMPLETED', winner: team };
  } else {
    const order = next.config.turnSequence;
    const autoPassed: PlayerId[] = [];
    // At most one full round of passes. RULES.md shows someone can always act within it.
    for (let i = 1; i <= order.length; i++) {
      const turnIndex = (acted.turnIndex + i) % order.length;
      next = { ...next, turnIndex, currentPlayer: order[turnIndex]! };
      if (canAct(next, next.currentPlayer)) break;
      autoPassed.push(next.currentPlayer);
    }
    entry = { ...entry, autoPassed };
  }
  next = { ...next, lastEntry: entry, history: [...next.history, entry] };
  return { ok: true, state: next, entry };
}

export const teamFinished = (state: GameState, team: TeamId): boolean =>
  Object.values(state.players).every((p) => p.team !== team || p.finished);

/** False when the player's turn must be passed automatically. */
export function canAct(state: GameState, id: PlayerId): boolean {
  if (legalMoves(state, id).length > 0) return true;
  return state.blocksRemaining[state.players[id].team] > 0 && hasLegalBlock(state);
}
