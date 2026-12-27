import { DIRECTIONS, isGoal, type WallGrid } from './board';
import type { Cell, Edge } from './types';

/**
 * Breadth-first search outward from a whole destination edge. Result[i] is the number
 * of steps from cell i to that edge, or -1 if it cannot be reached.
 *
 * Pawns are deliberately ignored: they move (or leave the board on finishing), so
 * only blocks can cut a route permanently.
 */
export function distancesToEdge(walls: WallGrid, size: number, goal: Edge): Int16Array {
  const dist = new Int16Array(size * size).fill(-1);
  const queue = new Int16Array(size * size);
  let tail = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!isGoal({ row, col }, goal, size)) continue;
      const i = row * size + col;
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head]!;
    for (const d of DIRECTIONS) {
      if ((walls[i]! & d.bit) !== 0) continue;
      const j = i + d.dr * size + d.dc;
      if (dist[j] !== -1) continue;
      dist[j] = dist[i]! + 1;
      queue[tail++] = j;
    }
  }
  return dist;
}

export const distanceAt = (dist: Int16Array, size: number, c: Cell): number => dist[c.row * size + c.col]!;
