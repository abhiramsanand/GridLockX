import { buildWalls } from './board';
import { distanceAt, distancesToEdge } from './paths';
import type { Cell, GameState, PlayerId } from './types';

export type Rating = 'MAGNIFICO' | 'INCREDIBLO';

/**
 * How many steps the last action was worth: steps added to the opponents' routes, less steps
 * added to the team's own, or steps the pawn itself gained. An ordinary move is worth 1.
 * Worked out from `lastEntry` alone, so every device agrees without needing earlier states.
 */
export function lastActionWorth(state: GameState): number {
  const e = state.lastEntry;
  if (!e || e.timeout || e.type === 'PASS') return 0;
  const { size } = state.config;
  const after = buildWalls(size, state.blocks);
  const actor = state.players[e.playerId];
  if (e.type === 'MOVE') {
    const field = distancesToEdge(after, size, actor.goal);
    return distanceAt(field, size, e.from) - distanceAt(field, size, e.to);
  }
  // The block just placed is always the newest one.
  const before = buildWalls(size, state.blocks.slice(0, -1));
  const route = (walls: Uint8Array, id: PlayerId, at: Cell) => distanceAt(distancesToEdge(walls, size, state.players[id].goal), size, at);
  return Object.values(state.players).reduce((sum, p) => {
    if (p.finished) return sum;
    const added = route(after, p.id, p.position) - route(before, p.id, p.position);
    return sum + (p.team === actor.team ? -added : added);
  }, 0);
}

/**
 * Set from simulated matches: about one MAGNIFICO a match and an INCREDIBLO every two or three.
 * Jumps gain only two steps and come in clusters when pawns meet, so they are not rated.
 */
export const RATING_STEPS = { INCREDIBLO: 7, MAGNIFICO: 5 } as const;

export function rateLastAction(state: GameState): Rating | null {
  const worth = lastActionWorth(state);
  if (worth >= RATING_STEPS.INCREDIBLO) return 'INCREDIBLO';
  return worth >= RATING_STEPS.MAGNIFICO ? 'MAGNIFICO' : null;
}
