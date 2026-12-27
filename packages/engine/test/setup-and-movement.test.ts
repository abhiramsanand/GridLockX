import { describe, expect, it } from 'vitest';
import { createMatch, findInconsistencies, isGoal, legalMoves, type GameState, type PlayerId } from '../src/index';
import { at, errorOf, H, move, place, play, position, V } from './helpers';

const targets = (s: GameState, id: PlayerId) =>
  legalMoves(s, id).map((m) => `${m.to.row},${m.to.col}`).sort();

describe('initial match', () => {
  const s = createMatch('m');
  it('has a 12x12 board, 16 blocks a team, and Blue Player 1 to start', () => {
    expect(s.config.size).toBe(12);
    expect(s.blocksRemaining).toEqual({ BLUE: 16, ORANGE: 16 });
    expect(s).toMatchObject({ blocks: [], currentPlayer: 'B1', status: 'ACTIVE', winner: null, version: 0 });
    expect(findInconsistencies(s)).toEqual([]);
  });
  it('places the pawns as specified', () => {
    const p = Object.fromEntries(Object.values(s.players).map((x) => [x.id, [x.position.row, x.position.col, x.goal]]));
    expect(p).toEqual({ B1: [0, 5, 'SOUTH'], B2: [11, 6, 'NORTH'], O1: [5, 0, 'EAST'], O2: [6, 11, 'WEST'] });
  });
  it('is plain JSON', () => expect(JSON.parse(JSON.stringify(s))).toEqual(s));
});

describe('destinations', () => {
  it.each([['NORTH', at(0, 7)], ['SOUTH', at(11, 0)], ['WEST', at(3, 0)], ['EAST', at(9, 11)]] as const)(
    '%s accepts its own edge only', (edge, cell) => {
      expect(isGoal(cell, edge, 12)).toBe(true);
      expect(isGoal(at(5, 5), edge, 12)).toBe(false);
    });
});

describe('movement', () => {
  it('allows one orthogonal step', () => {
    const s = position({ pawns: { B1: at(4, 4) } });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5', '5,4']);
    expect(play(s, move(s, at(5, 4))).players.B1).toMatchObject({ position: at(5, 4), stats: { moves: 1, jumps: 0 } });
  });
  it('rejects diagonals, long moves and standing still', () => {
    const s = position({ pawns: { B1: at(4, 4) } });
    expect(errorOf(s, move(s, at(5, 5)))).toBe('ILLEGAL_MOVE');
    expect(errorOf(s, move(s, at(6, 4)))).toBe('ILLEGAL_MOVE');
    expect(errorOf(s, move(s, at(4, 4)))).toBe('CELL_OCCUPIED');
  });
  it('rejects leaving the board', () => {
    const s = createMatch('m');
    expect(errorOf(s, move(s, at(-1, 5)))).toBe('OUT_OF_BOUNDS');
  });
  it('rejects walking through a block, from both sides and both halves', () => {
    for (const col of [4, 5]) {
      const down = position({ pawns: { B1: at(4, col) }, blocks: [H(4, 4)] });
      expect(errorOf(down, move(down, at(5, col)))).toBe('BLOCKED_BY_WALL');
      const up = position({ pawns: { B1: at(5, col) }, blocks: [H(4, 4)] });
      expect(errorOf(up, move(up, at(4, col)))).toBe('BLOCKED_BY_WALL');
    }
    for (const row of [4, 5]) {
      const right = position({ pawns: { B1: at(row, 4) }, blocks: [V(4, 4)] });
      expect(errorOf(right, move(right, at(row, 5)))).toBe('BLOCKED_BY_WALL');
      const left = position({ pawns: { B1: at(row, 5) }, blocks: [V(4, 4)] });
      expect(errorOf(left, move(left, at(row, 4)))).toBe('BLOCKED_BY_WALL');
    }
  });
  it('does not block cells beyond the ends of a block', () => {
    const s = position({ pawns: { B1: at(4, 6) }, blocks: [H(4, 4)] });
    expect(targets(s, 'B1')).toContain('5,6');
  });
});

describe('jumps', () => {
  it('goes straight over an opponent, and only straight', () => {
    const s = position({ pawns: { B1: at(4, 4), O1: at(5, 4) } });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5', '6,4']);
    expect(play(s, move(s, at(6, 4))).players.B1.stats.jumps).toBe(1);
    expect(errorOf(s, move(s, at(5, 4)))).toBe('CELL_OCCUPIED');
  });
  it('goes diagonally when a block is behind the opponent', () => {
    const s = position({ pawns: { B1: at(4, 4), O1: at(5, 4) }, blocks: [H(5, 4)] });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5', '5,3', '5,5']);
  });
  it('goes diagonally when the board edge is behind the opponent', () => {
    const s = position({ pawns: { O1: at(4, 1), B1: at(4, 0) }, turn: 'O1' });
    expect(targets(s, 'O1')).toEqual(['3,0', '3,1', '4,2', '5,0', '5,1']);
  });
  it('goes diagonally when another pawn is behind the opponent', () => {
    const s = position({ pawns: { B1: at(4, 4), O1: at(5, 4), O2: at(6, 4) } });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5', '5,3', '5,5']);
  });
  it('never crosses a block', () => {
    const between = position({ pawns: { B1: at(4, 4), O1: at(5, 4) }, blocks: [H(4, 4)] });
    expect(targets(between, 'B1')).toEqual(['3,4', '4,3', '4,5']);
    const side = position({ pawns: { B1: at(4, 4), O1: at(5, 4) }, blocks: [H(5, 4), V(5, 4)] });
    expect(targets(side, 'B1')).toEqual(['3,4', '4,3', '4,5', '5,3']);
  });
  it('never lands on a pawn', () => {
    const s = position({ pawns: { B1: at(4, 4), O1: at(5, 4), O2: at(5, 5) }, blocks: [H(5, 4)] });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5', '5,3']);
  });
  it('does not jump a teammate', () => {
    const s = position({ pawns: { B1: at(4, 4), B2: at(5, 4) } });
    expect(targets(s, 'B1')).toEqual(['3,4', '4,3', '4,5']);
  });
  it('can finish by jumping', () => {
    const s = position({ pawns: { B1: at(9, 2), O1: at(10, 2) } });
    expect(play(s, move(s, at(11, 2))).players.B1.finished).toBe(true);
  });
  it('ignores pawns that have finished', () => {
    const s = position({ pawns: { B1: at(4, 10), O1: at(4, 11) }, finished: ['O1'] });
    expect(targets(s, 'B1')).toContain('4,11');
  });
});

it('placing counts as the whole turn', () => {
  const s = play(createMatch('m'), place(createMatch('m'), H(3, 3)));
  expect(s.currentPlayer).toBe('O1');
  expect(errorOf(s, move(s, at(1, 5), 'B1'))).toBe('NOT_YOUR_TURN');
});
