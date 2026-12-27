import { describe, expect, it } from 'vitest';
import {
  applyAction, buildWalls, CLASSIC_2V2, createMatch, createRng, distancesToEdge, isGoal, legalBlocks, playersSealedBy,
  type Block, type Cell, type Edge,
} from '../src/index';
import { at, errorOf, H, place, play, position, V } from './helpers';

describe('block placement', () => {
  it.each([['horizontal', H(5, 5)], ['vertical', V(5, 5)]])('places a %s block and spends one', (_n, b) => {
    const s = createMatch('m');
    const next = play(s, place(s, b));
    expect(next.blocks).toEqual([{ ...b, by: 'B1', team: 'BLUE' }]);
    expect(next.blocksRemaining).toEqual({ BLUE: 15, ORANGE: 16 });
    expect(next.players.B1.stats.blocksPlaced).toBe(1);
  });
  it('accepts the corners and rejects anything past them', () => {
    const s = createMatch('m');
    for (const b of [H(0, 0), V(0, 0), H(10, 10), V(10, 10)]) expect(errorOf(s, place(s, b))).toBeNull();
    for (const b of [H(-1, 0), H(0, 11), V(11, 0), V(0, -1)]) expect(errorOf(s, place(s, b))).toBe('BLOCK_OUT_OF_BOUNDS');
  });
  it('rejects overlaps, including half overlaps, but lets ends touch', () => {
    const h = position({ blocks: [H(5, 5)] });
    for (const c of [4, 5, 6]) expect(errorOf(h, place(h, H(5, c)))).toBe('BLOCK_OVERLAP');
    for (const c of [3, 7]) expect(errorOf(h, place(h, H(5, c)))).toBeNull();
    const v = position({ blocks: [V(5, 5)] });
    for (const r of [4, 5, 6]) expect(errorOf(v, place(v, V(r, 5)))).toBe('BLOCK_OVERLAP');
    for (const r of [3, 7]) expect(errorOf(v, place(v, V(r, 5)))).toBeNull();
  });
  it('rejects crossings but allows a T', () => {
    const s = position({ blocks: [H(5, 5)] });
    expect(errorOf(s, place(s, V(5, 5)))).toBe('BLOCK_CROSSING');
    expect(errorOf(s, place(s, V(5, 6)))).toBeNull();
  });
  it('can forbid blocks beside pawns by configuration', () => {
    const s = createMatch('m', { ...CLASSIC_2V2, allowBlocksBesidePawns: false });
    expect(errorOf(s, place(s, H(0, 5)))).toBe('BLOCK_BESIDE_PAWN');
    expect(errorOf(createMatch('m'), place(s, H(0, 5)))).toBeNull();
  });
});

describe('team inventory', () => {
  it('is shared by teammates and separate between teams', () => {
    let s = createMatch('m');
    s = play(s, place(s, H(2, 0)));
    s = play(s, place(s, H(2, 3)));
    s = play(s, place(s, H(2, 7)));
    expect(s.blocksRemaining).toEqual({ BLUE: 14, ORANGE: 15 });
  });
  it('rejects a block at zero, whichever teammate asks', () => {
    for (const turn of ['B1', 'B2'] as const) {
      const s = position({ stock: { BLUE: 0 }, turn });
      expect(errorOf(s, place(s, H(5, 5)))).toBe('NO_BLOCKS_LEFT');
    }
  });
});

describe('sealed routes', () => {
  // A wall across rows 5|6 leaves only column 10-11 open; the last block would close it.
  const almost = [0, 2, 4, 6, 8].map((c) => H(5, c));
  it('rejects the block that closes the last gap, names who is sealed, and spends nothing', () => {
    const s = position({ blocks: almost, stock: { BLUE: 11 } });
    const r = applyAction(s, place(s, H(5, 10)));
    expect(r).toMatchObject({ ok: false, error: { code: 'BLOCK_SEALS_PATH', players: ['B1', 'B2'] } });
    expect(s.blocksRemaining.BLUE).toBe(11);
    expect(s.blocks).toHaveLength(5);
  });
  it('allows it once the players it would seal have finished', () => {
    const s = position({ blocks: almost, pawns: { B1: at(11, 0) }, finished: ['B1'] });
    expect(playersSealedBy(s, H(5, 10))).toEqual(['B2']);
  });
  it('rejects boxing in a single pawn, including one that is not on the acting team', () => {
    const s = position({ pawns: { O1: at(0, 0) }, blocks: [H(0, 0)] });
    expect(applyAction(s, place(s, V(0, 1)))).toMatchObject({
      ok: false, error: { code: 'BLOCK_SEALS_PATH', players: ['O1'] },
    });
  });
  it('is not fooled by a pawn standing in a corridor', () => {
    const s = position({ blocks: almost, pawns: { O2: at(5, 10), O1: at(5, 11) } });
    expect(playersSealedBy(s, H(0, 0))).toEqual([]);
  });
});

describe('path search against an independent reference', () => {
  /** Different representation (a list of cut pairs) and a different algorithm (relaxation). */
  function reference(blocks: Block[], goal: Edge): number[] {
    const cuts = new Set<string>();
    const cut = (a: Cell, b: Cell) => cuts.add(`${a.row},${a.col}|${b.row},${b.col}`).add(`${b.row},${b.col}|${a.row},${a.col}`);
    for (const { row, col, orientation } of blocks) {
      for (const k of [0, 1]) {
        if (orientation === 'HORIZONTAL') cut(at(row, col + k), at(row + 1, col + k));
        else cut(at(row + k, col), at(row + k, col + 1));
      }
    }
    const d = Array.from({ length: 144 }, (_, i) => (isGoal(at(Math.floor(i / 12), i % 12), goal, 12) ? 0 : Infinity));
    for (let changed = true; changed;) {
      changed = false;
      for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
        for (const [r2, c2] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]] as const) {
          if (r2 < 0 || c2 < 0 || r2 > 11 || c2 > 11 || cuts.has(`${r},${c}|${r2},${c2}`)) continue;
          if (d[r2 * 12 + c2]! + 1 < d[r * 12 + c]!) { d[r * 12 + c] = d[r2 * 12 + c2]! + 1; changed = true; }
        }
      }
    }
    return d.map((x) => (x === Infinity ? -1 : x));
  }

  it('agrees on 200 random boards, sealed regions included', () => {
    const rng = createRng(42);
    let sealed = 0;
    for (let n = 0; n < 200; n++) {
      const blocks: Block[] = Array.from({ length: 10 + Math.floor(rng() * 60) }, () => ({
        row: Math.floor(rng() * 11), col: Math.floor(rng() * 11), orientation: rng() < 0.5 ? 'HORIZONTAL' : 'VERTICAL',
      }));
      for (const goal of ['NORTH', 'SOUTH', 'EAST', 'WEST'] as const) {
        const got = [...distancesToEdge(buildWalls(12, blocks), 12, goal)];
        expect(got).toEqual(reference(blocks, goal));
        if (got.includes(-1)) sealed++;
      }
    }
    expect(sealed).toBeGreaterThan(20);
  });
  it('offers all 242 placements on an empty board', () => {
    expect([...legalBlocks(createMatch('m'))]).toHaveLength(242);
  });
});
