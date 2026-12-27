import { describe, expect, it } from 'vitest';
import { createMatch, lastActionWorth, rateLastAction, resolveTimeout, type Block } from '../src/index';
import { at, H, move, place, play, position, V } from './helpers';

/** Walls off column 0 from row 1 down, leaving a lane open at its head and foot. */
const lane = (depth: number): Block[] => Array.from({ length: depth }, (_, i) => V(1 + i * 2, 0));

describe('move ratings', () => {
  it('does not rate ordinary moves, retreats or a new match', () => {
    const s = createMatch('m');
    expect(rateLastAction(s)).toBeNull();
    expect(lastActionWorth(play(s, move(s, at(1, 5))))).toBe(1);
    const back = position({ pawns: { B1: at(4, 4) } });
    expect(rateLastAction(play(back, move(back, at(3, 4))))).toBeNull();
  });
  it('counts what a jump gains but does not rate it', () => {
    const s = position({ pawns: { B1: at(4, 4), O1: at(5, 4) } });
    const next = play(s, move(s, at(6, 4)));
    expect(lastActionWorth(next)).toBe(2);
    expect(rateLastAction(next)).toBeNull();
  });
  it('rates blocks by the detour they force', () => {
    // B1 at the foot of the lane must climb out over the top and come back down.
    const small = position({ pawns: { B1: at(2, 0) }, blocks: lane(1), turn: 'O1' });
    const s1 = play(small, place(small, H(2, 0)));
    const big = position({ pawns: { B1: at(8, 0) }, blocks: lane(4), turn: 'O1' });
    const s2 = play(big, place(big, H(8, 0)));
    expect(lastActionWorth(s1)).toBe(6);
    expect(rateLastAction(s1)).toBe('MAGNIFICO');
    expect(rateLastAction(s2)).toBe('INCREDIBLO');
  });
  it('never praises hurting your own team', () => {
    const s = position({ pawns: { B1: at(8, 0) }, blocks: lane(4), turn: 'B2' });
    expect(lastActionWorth(play(s, place(s, H(8, 0))))).toBeLessThan(0);
  });
  it('never rates the clock, and does not need history', () => {
    const r = resolveTimeout(createMatch('m'), 'B1', 0, 't');
    expect(r.ok && lastActionWorth(r.state)).toBe(0);
    const s = position({ pawns: { B1: at(8, 0) }, blocks: lane(4), turn: 'O1' });
    expect(rateLastAction({ ...play(s, place(s, H(8, 0))), history: [] })).toBe('INCREDIBLO');
  });
});
