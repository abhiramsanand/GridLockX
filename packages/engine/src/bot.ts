import { validateBlock } from './blocks';
import { addBlock, cellsBeside, DIRECTIONS, sameCell, step } from './board';
import { opponentOf } from './config';
import { applyAction, bestStep } from './engine';
import { legalMoves, wallsOf } from './movement';
import { distanceAt, distancesToEdge } from './paths';
import type { Block, Cell, GameAction, GameState, PlayerId, TeamId } from './types';

export type BotLevel = 'CASUAL' | 'SHARP';
/** Returns a number in [0, 1). Injected so that games can be replayed exactly. */
export type Rng = () => number;

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Choice = { type: 'MOVE'; to: Cell } | { type: 'PLACE_BLOCK'; block: Block };

/**
 * depth: actions looked ahead. width: blocks considered per turn. stock: what one unspent
 * block is worth, in steps. lapse: chance of just walking on without thinking.
 */
export const BOT_TUNING: Record<BotLevel, { depth: number; width: number; stock: number; lapse: number }> = {
  CASUAL: { depth: 1, width: 3, stock: 0.5, lapse: 0.35 },
  SHARP: { depth: 2, width: 6, stock: 1.8, lapse: 0 },
};

/** Picks a legal action for the current player by a small minimax search over route lengths. */
export function chooseBotAction(state: GameState, level: BotLevel, rng: Rng, actionId: string): GameAction | null {
  const id = state.currentPlayer;
  const choice = choose({ ...state, history: [] }, level, rng);
  return choice && { ...choice, playerId: id, expectedVersion: state.version, actionId };
}

function choose(state: GameState, level: BotLevel, rng: Rng): Choice | null {
  const { depth, lapse } = BOT_TUNING[level];
  if (rng() < lapse) {
    const stroll = bestStep(state, state.currentPlayer);
    if (stroll) return { type: 'MOVE', to: stroll.to };
  }
  const { team } = state.players[state.currentPlayer];
  let best: { choice: Choice; value: number } | null = null;
  for (const choice of candidates(state, level)) {
    const next = after(state, choice);
    if (!next) continue;
    const value: number = search(next, depth - 1, team, level, best?.value ?? -Infinity, Infinity) + rng() * 0.05;
    if (!best || value > best.value) best = { choice, value };
  }
  if (best) return best.choice;
  const block = state.blocksRemaining[team] > 0 ? anyLegalBlock(state, rng) : null;
  return block && { type: 'PLACE_BLOCK', block };
}

/** Plays through the real rules, so the bot can never plan something illegal. */
function after(state: GameState, choice: Choice): GameState | null {
  const r = applyAction(state, {
    ...choice, playerId: state.currentPlayer, expectedVersion: state.version, actionId: `plan${state.version}`,
  });
  return r.ok ? { ...r.state, history: [] } : null;
}

function search(state: GameState, depth: number, team: TeamId, level: BotLevel, alpha: number, beta: number): number {
  if (depth === 0 || state.status !== 'ACTIVE') return evaluate(state, team, level);
  const mine = state.players[state.currentPlayer].team === team;
  let value = mine ? -Infinity : Infinity;
  for (const choice of candidates(state, level)) {
    const next = after(state, choice);
    if (!next) continue;
    const v = search(next, depth - 1, team, level, alpha, beta);
    value = mine ? Math.max(value, v) : Math.min(value, v);
    if (mine) alpha = Math.max(alpha, value);
    else beta = Math.min(beta, value);
    if (alpha >= beta) break;
  }
  return Number.isFinite(value) ? value : evaluate(state, team, level);
}

function evaluate(state: GameState, team: TeamId, level: BotLevel): number {
  const foe = opponentOf(team);
  if (state.winner) return state.winner === team ? 1000 : -1000;
  const d = routes(state, wallsOf(state));
  const stock = (state.blocksRemaining[team] - state.blocksRemaining[foe]) * BOT_TUNING[level].stock;
  return teamCost(state, foe, d) - teamCost(state, team, d) + stock;
}

function routes(state: GameState, walls: Uint8Array): Record<PlayerId, number> {
  const size = state.config.size;
  return Object.fromEntries(Object.values(state.players).map((p) => [
    p.id, p.finished ? 0 : distanceAt(distancesToEdge(walls, size, p.goal), size, p.position),
  ])) as Record<PlayerId, number>;
}

/** A team is only as fast as its slower runner, but both routes matter. */
function teamCost(state: GameState, team: TeamId, d: Record<PlayerId, number>): number {
  const own = Object.values(state.players).filter((p) => p.team === team).map((p) => d[p.id]);
  return Math.max(...own) + 0.5 * Math.min(...own);
}

/** The best two steps, and the few blocks that lengthen the opponents' routes most. */
function candidates(state: GameState, level: BotLevel): Choice[] {
  const id = state.currentPlayer;
  const me = state.players[id];
  const size = state.config.size;
  const walls = wallsOf(state);
  const field = distancesToEdge(walls, size, me.goal);
  const steps: Choice[] = legalMoves(state, id, walls)
    .sort((a, b) => distanceAt(field, size, a.to) - distanceAt(field, size, b.to))
    .slice(0, 2)
    .map((m) => ({ type: 'MOVE', to: m.to }));
  if (state.blocksRemaining[me.team] === 0) return steps;

  const foe = opponentOf(me.team);
  const gap = (d: Record<PlayerId, number>) => teamCost(state, foe, d) - teamCost(state, me.team, d);
  const now = gap(routes(state, walls));
  const blocks = blocksOnRoutes(state, foe, walls)
    .map((block) => {
      const grid = walls.slice();
      addBlock(grid, size, block);
      return { block, gain: gap(routes(state, grid)) - now };
    })
    .filter((b) => b.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, BOT_TUNING[level].width)
    .map(({ block }): Choice => ({ type: 'PLACE_BLOCK', block }));
  return [...steps, ...blocks];
}

/** Blocks touching the next few steps of each opponent's shortest route. */
function blocksOnRoutes(state: GameState, team: TeamId, walls: Uint8Array): Block[] {
  const size = state.config.size;
  const seen = new Map<string, Block>();
  for (const p of Object.values(state.players)) {
    if (p.team !== team || p.finished) continue;
    const dist = distancesToEdge(walls, size, p.goal);
    let at = p.position;
    for (let n = 0; n < 6 && distanceAt(dist, size, at) > 0; n++) {
      const here = at;
      const dir = DIRECTIONS.find(
        (d) => (walls[here.row * size + here.col]! & d.bit) === 0 &&
          distanceAt(dist, size, step(here, d)) === distanceAt(dist, size, here) - 1,
      )!;
      const next = step(here, dir);
      const orientation = dir.dr !== 0 ? 'HORIZONTAL' : 'VERTICAL';
      const row = Math.min(here.row, next.row);
      const col = Math.min(here.col, next.col);
      for (const shift of [0, -1]) {
        const b: Block = orientation === 'HORIZONTAL'
          ? { row, col: col + shift, orientation }
          : { row: row + shift, col, orientation };
        seen.set(`${b.row}:${b.col}:${orientation}`, b);
      }
      at = next;
    }
  }
  return [...seen.values()];
}

/** For a finished player who must place something: prefer spots away from their teammate. */
function anyLegalBlock(state: GameState, rng: Rng): Block | null {
  const cells = state.config.size - 1;
  const total = cells * cells * 2;
  const offset = Math.floor(rng() * total);
  let fallback: Block | null = null;
  for (let k = 0; k < total; k++) {
    const i = (offset + k) % total;
    const b: Block = {
      row: Math.floor(i / 2 / cells),
      col: Math.floor(i / 2) % cells,
      orientation: i % 2 === 0 ? 'HORIZONTAL' : 'VERTICAL',
    };
    if (validateBlock(state, b)) continue;
    const nearPawn = Object.values(state.players).some(
      (p) => !p.finished && cellsBeside(b).some((c) => sameCell(c, p.position)),
    );
    if (!nearPawn) return b;
    fallback ??= b;
  }
  return fallback;
}

