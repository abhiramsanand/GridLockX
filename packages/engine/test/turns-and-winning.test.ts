import { describe, expect, it } from 'vitest';
import {
  applyAction, createMatch, legalMoves, parseAction, resolveTimeout, type GameAction, type GameState,
} from '../src/index';
import { at, errorOf, H, move, place, play, position, V } from './helpers';

describe('turn sequence', () => {
  it('runs B1, O1, B2, O2 and repeats', () => {
    let s = createMatch('m');
    const seen = [];
    for (const to of [at(1, 5), at(5, 1), at(10, 6), at(6, 10), at(2, 5)]) {
      seen.push(s.currentPlayer);
      s = play(s, move(s, to));
    }
    expect(seen).toEqual(['B1', 'O1', 'B2', 'O2', 'B1']);
    expect(s.version).toBe(5);
    expect(s.history.map((h) => h.version)).toEqual([1, 2, 3, 4, 5]);
  });
  it('rejects acting out of turn, even for a teammate', () => {
    const s = createMatch('m');
    expect(errorOf(s, move(s, at(5, 1), 'O1'))).toBe('NOT_YOUR_TURN');
    expect(errorOf(s, move(s, at(10, 6), 'B2'))).toBe('NOT_YOUR_TURN');
  });
});

describe('finished players', () => {
  const arrive = () => {
    const s = position({ pawns: { B1: at(10, 0) } });
    return play(s, move(s, at(11, 0)));
  };
  /** Orange and B2 shuffle until it is B1's turn again. */
  const toB1 = (s: GameState) => {
    while (s.currentPlayer !== 'B1' && s.status === 'ACTIVE') {
      const next = legalMoves(s, s.currentPlayer)[0]!;
      s = play(s, move(s, next.to));
    }
    return s;
  };
  it('are marked finished, and one alone does not win', () => {
    const s = arrive();
    expect(s.players.B1).toMatchObject({ finished: true, finishedAt: 1 });
    expect(s).toMatchObject({ status: 'ACTIVE', winner: null });
    expect(s.lastEntry).toMatchObject({ type: 'MOVE', finished: true });
  });
  it('still get turns: they cannot move but can place', () => {
    const s = toB1(arrive());
    expect(s.currentPlayer).toBe('B1');
    expect(errorOf(s, move(s, at(10, 0)))).toBe('PLAYER_FINISHED');
    expect(play(s, place(s, H(3, 3))).blocksRemaining.BLUE).toBe(15);
  });
  it('are passed automatically without blocks, and the pass is recorded', () => {
    let s = arrive();
    s = { ...s, blocksRemaining: { BLUE: 0, ORANGE: 16 } };
    for (const to of [at(5, 1), at(10, 6), at(6, 10)]) s = play(s, move(s, to));
    expect(s.currentPlayer).toBe('O1');
    expect(s.lastEntry?.autoPassed).toEqual(['B1']);
  });
  it('win only on their own destination edge', () => {
    const s = position({ pawns: { B1: at(5, 10) } });
    expect(play(s, move(s, at(5, 11))).players.B1.finished).toBe(false);
  });
});

it('passes a travelling player who has no legal move and no blocks', () => {
  // O1 is in the corner: a block to the east, and to the south a teammate they may not jump.
  const s = position({ pawns: { O1: at(0, 0), O2: at(1, 0) }, blocks: [V(0, 0)], stock: { ORANGE: 0 } });
  expect(legalMoves(s, 'O1')).toEqual([]);
  const next = play(s, move(s, at(1, 5)));
  expect(next.lastEntry?.autoPassed).toEqual(['O1']);
  expect(next.currentPlayer).toBe('B2');
});

describe('winning', () => {
  const last = () => position({ pawns: { B1: at(11, 0), B2: at(1, 3) }, finished: ['B1'], turn: 'B2' });
  it('needs both teammates home, then stops the match', () => {
    const s = last();
    const end = play(s, move(s, at(0, 3)));
    expect(end).toMatchObject({ status: 'COMPLETED', winner: 'BLUE' });
    expect(errorOf(end, move(end, at(5, 1), 'O1'))).toBe('MATCH_OVER');
    expect(errorOf(end, place(end, H(5, 5), 'O1'))).toBe('MATCH_OVER');
    expect(resolveTimeout(end, end.currentPlayer, end.version, 'x')).toMatchObject({ ok: false, error: { code: 'MATCH_OVER' } });
  });
  it('works for Orange too', () => {
    const s = position({ pawns: { O1: at(2, 11), O2: at(7, 1) }, finished: ['O1'], turn: 'O2' });
    expect(play(s, move(s, at(7, 0))).winner).toBe('ORANGE');
  });
});

describe('duplicate, stale and concurrent actions', () => {
  it('applies a repeated action once', () => {
    const s = createMatch('m');
    const a = move(s, at(1, 5));
    expect(errorOf(play(s, a), a)).toBe('DUPLICATE_ACTION');
  });
  it('lets only one of two actions made against the same version through', () => {
    const s = createMatch('m');
    const [first, second] = [move(s, at(1, 5)), place(s, H(5, 5))];
    expect(errorOf(play(s, first), second)).toBe('STALE_STATE');
  });
  it('recognises a duplicate of the last action even when history is stored elsewhere', () => {
    const s = createMatch('m');
    const a = move(s, at(1, 5));
    expect(errorOf({ ...play(s, a), history: [] }, a)).toBe('DUPLICATE_ACTION');
  });
});

describe('untrusted input', () => {
  const ok = { type: 'MOVE', playerId: 'B1', expectedVersion: 0, actionId: 'a', to: { row: 1, col: 5 } };
  it('keeps only known fields', () => {
    expect(parseAction({ ...ok, winner: 'BLUE', blocksRemaining: 99 })).toEqual(ok);
  });
  it.each([
    null, 7, 'MOVE', {}, { ...ok, playerId: 'X' }, { ...ok, playerId: '__proto__' }, { ...ok, type: 'WIN' },
    { ...ok, to: { row: 1.5, col: 5 } }, { ...ok, to: { row: '1', col: 5 } }, { ...ok, to: null },
    { ...ok, expectedVersion: NaN }, { ...ok, actionId: '' }, { ...ok, actionId: 'a/b' },
    { ...ok, type: 'PLACE_BLOCK' }, { ...ok, type: 'PLACE_BLOCK', block: { row: 1, col: 1, orientation: 'UP' } },
  ])('rejects %j', (bad) => {
    expect(parseAction(bad)).toBeNull();
    expect(applyAction(createMatch('m'), bad as GameAction)).toMatchObject({ ok: false, error: { code: 'MALFORMED_ACTION' } });
  });
});

describe('timeouts', () => {
  it('take the shortest-path step for a travelling player', () => {
    const r = resolveTimeout(createMatch('m'), 'B1', 0, 't');
    expect(r).toMatchObject({ ok: true, entry: { type: 'MOVE', to: at(1, 5), timeout: true } });
    if (r.ok) expect(r.state.players.B1.stats).toMatchObject({ timeouts: 1, moves: 1 });
  });
  it('pass for a finished player without spending a block', () => {
    const s = position({ pawns: { B1: at(11, 0) }, finished: ['B1'] });
    const r = resolveTimeout(s, 'B1', 0, 't');
    expect(r).toMatchObject({ ok: true, entry: { type: 'PASS' }, state: { currentPlayer: 'O1', blocksRemaining: { BLUE: 16 } } });
  });
  it('do nothing if the turn has already moved on', () => {
    expect(resolveTimeout(createMatch('m'), 'O1', 0, 't')).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
  });
});
