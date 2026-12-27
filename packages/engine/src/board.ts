import type { Block, Cell, Edge } from './types';

export interface Direction {
  dr: number;
  dc: number;
  bit: number;
}
const N: Direction = { dr: -1, dc: 0, bit: 1 };
const E: Direction = { dr: 0, dc: 1, bit: 2 };
const S: Direction = { dr: 1, dc: 0, bit: 4 };
const W: Direction = { dr: 0, dc: -1, bit: 8 };
export const DIRECTIONS: readonly Direction[] = [N, E, S, W];

export const perpendicular = (d: Direction): readonly Direction[] => (d.dr === 0 ? [N, S] : [E, W]);
export const step = (c: Cell, d: Direction): Cell => ({ row: c.row + d.dr, col: c.col + d.dc });
export const sameCell = (a: Cell, b: Cell): boolean => a.row === b.row && a.col === b.col;
export const inBounds = (c: Cell, size: number): boolean =>
  c.row >= 0 && c.col >= 0 && c.row < size && c.col < size;

export function isGoal(c: Cell, goal: Edge, size: number): boolean {
  switch (goal) {
    case 'NORTH': return c.row === 0;
    case 'SOUTH': return c.row === size - 1;
    case 'WEST': return c.col === 0;
    case 'EAST': return c.col === size - 1;
  }
}

/** The four cells around a block; each pair across it is disconnected. */
export function cellsBeside(b: Block): Cell[] {
  return [
    { row: b.row, col: b.col },
    { row: b.row, col: b.col + 1 },
    { row: b.row + 1, col: b.col },
    { row: b.row + 1, col: b.col + 1 },
  ];
}

/**
 * Closed sides of every cell as a bitmask (including the board boundary).
 * The single source of truth for "can you walk from here to there".
 */
export type WallGrid = Uint8Array;

export function buildWalls(size: number, blocks: readonly Block[]): WallGrid {
  const walls = new Uint8Array(size * size);
  for (let i = 0; i < size; i++) {
    walls[i]! |= N.bit;
    walls[(size - 1) * size + i]! |= S.bit;
    walls[i * size]! |= W.bit;
    walls[i * size + size - 1]! |= E.bit;
  }
  for (const b of blocks) addBlock(walls, size, b);
  return walls;
}

export function addBlock(walls: WallGrid, size: number, b: Block): void {
  const i = b.row * size + b.col;
  if (b.orientation === 'HORIZONTAL') {
    walls[i]! |= S.bit;
    walls[i + 1]! |= S.bit;
    walls[i + size]! |= N.bit;
    walls[i + size + 1]! |= N.bit;
  } else {
    walls[i]! |= E.bit;
    walls[i + size]! |= E.bit;
    walls[i + 1]! |= W.bit;
    walls[i + size + 1]! |= W.bit;
  }
}

export const isOpen = (walls: WallGrid, size: number, c: Cell, d: Direction): boolean =>
  (walls[c.row * size + c.col]! & d.bit) === 0;
