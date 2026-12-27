import { addBlock, cellsBeside, sameCell } from './board';
import { wallsOf } from './movement';
import { distanceAt, distancesToEdge } from './paths';
import type { Block, GameState, Orientation, PlayerId, RuleError } from './types';

const ORIENTATIONS: readonly Orientation[] = ['HORIZONTAL', 'VERTICAL'];

/** Rules that need no pathfinding. */
function checkGeometry(state: GameState, b: Block): RuleError | null {
  const last = state.config.size - 2;
  if (b.row < 0 || b.col < 0 || b.row > last || b.col > last) {
    return { code: 'BLOCK_OUT_OF_BOUNDS', message: 'The block must fit entirely on the board.' };
  }
  for (const o of state.blocks) {
    if (o.orientation !== b.orientation) {
      if (sameCell(o, b)) return { code: 'BLOCK_CROSSING', message: 'Blocks cannot cross each other.' };
      continue;
    }
    const along = b.orientation === 'HORIZONTAL' ? Math.abs(o.col - b.col) : Math.abs(o.row - b.row);
    const sameLine = b.orientation === 'HORIZONTAL' ? o.row === b.row : o.col === b.col;
    if (sameLine && along < 2) {
      return { code: 'BLOCK_OVERLAP', message: 'Another block is already there.' };
    }
  }
  if (!state.config.allowBlocksBesidePawns) {
    const touched = Object.values(state.players).filter(
      (p) => !p.finished && cellsBeside(b).some((c) => sameCell(c, p.position)),
    );
    if (touched.length > 0) {
      return {
        code: 'BLOCK_BESIDE_PAWN',
        message: 'Blocks cannot touch a cell with a pawn on it.',
        players: touched.map((p) => p.id),
      };
    }
  }
  return null;
}

/** Unfinished players who could no longer reach their destination edge if `b` were placed. */
export function playersSealedBy(state: GameState, b: Block): PlayerId[] {
  const size = state.config.size;
  const walls = wallsOf(state);
  addBlock(walls, size, b);
  return Object.values(state.players)
    .filter((p) => !p.finished && distanceAt(distancesToEdge(walls, size, p.goal), size, p.position) < 0)
    .map((p) => p.id);
}

/** Everything about a placement except whose turn it is and their inventory. */
export function validateBlock(state: GameState, b: Block): RuleError | null {
  const geometry = checkGeometry(state, b);
  if (geometry) return geometry;
  const sealed = playersSealedBy(state, b);
  if (sealed.length > 0) {
    return { code: 'BLOCK_SEALS_PATH', message: 'Every player must keep a route to their destination.', players: sealed };
  }
  return null;
}

/** Lazily yields every legal placement, in a stable order. */
export function* legalBlocks(state: GameState): Generator<Block> {
  for (let row = 0; row < state.config.size - 1; row++) {
    for (let col = 0; col < state.config.size - 1; col++) {
      for (const orientation of ORIENTATIONS) {
        const b: Block = { row, col, orientation };
        if (!validateBlock(state, b)) yield b;
      }
    }
  }
}

export const hasLegalBlock = (state: GameState): boolean => !legalBlocks(state).next().done;
