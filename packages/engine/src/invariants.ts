import { cellsBeside, inBounds, isGoal, sameCell } from './board';
import { TEAM_IDS } from './config';
import { wallsOf } from './movement';
import { distanceAt, distancesToEdge } from './paths';
import type { GameState } from './types';

/** Returns every broken rule found in a state; empty means consistent. Used by tests and the simulator. */
export function findInconsistencies(s: GameState): string[] {
  const out: string[] = [];
  const size = s.config.size;
  const players = Object.values(s.players);
  const walls = wallsOf(s);

  for (const team of TEAM_IDS) {
    const placed = s.blocks.filter((b) => b.team === team).length;
    if (placed + s.blocksRemaining[team] !== s.config.blocksPerTeam) out.push(`${team} block count does not add up`);
    if (s.blocksRemaining[team] < 0) out.push(`${team} inventory is negative`);
  }
  for (const p of players) {
    if (!inBounds(p.position, size)) out.push(`${p.id} is off the board`);
    if (p.finished !== isGoal(p.position, p.goal, size)) out.push(`${p.id} finished flag is wrong`);
    if (distanceAt(distancesToEdge(walls, size, p.goal), size, p.position) < 0) out.push(`${p.id} has no route`);
    const placed = s.blocks.filter((b) => b.by === p.id).length;
    if (placed !== p.stats.blocksPlaced) out.push(`${p.id} block stat is wrong`);
    for (const q of players) {
      if (p.id < q.id && !p.finished && !q.finished && sameCell(p.position, q.position)) {
        out.push(`${p.id} and ${q.id} share a cell`);
      }
    }
  }
  s.blocks.forEach((a, i) => {
    if (cellsBeside(a).some((c) => !inBounds(c, size))) out.push('block off the board');
    for (const b of s.blocks.slice(i + 1)) {
      const dr = Math.abs(a.row - b.row);
      const dc = Math.abs(a.col - b.col);
      const clash = a.orientation !== b.orientation ? dr + dc === 0
        : a.orientation === 'HORIZONTAL' ? dr === 0 && dc < 2 : dc === 0 && dr < 2;
      if (clash) out.push('blocks collide');
    }
  });
  const winners = TEAM_IDS.filter((t) => players.every((p) => p.team !== t || p.finished));
  if ((winners[0] ?? null) !== s.winner || winners.length > 1) out.push('winner is wrong');
  if ((s.status === 'COMPLETED') !== (s.winner !== null)) out.push('status does not match winner');
  if (s.config.turnSequence[s.turnIndex] !== s.currentPlayer) out.push('turn pointer is wrong');
  return out;
}
