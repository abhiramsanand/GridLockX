import { chooseBotAction, createRng, type GameAction } from '@gridlockx/engine';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { afterAll, describe, expect, it } from 'vitest';
import { client, closeAll, code, must, startedMatch, step } from './clients';

afterAll(closeAll);

describe('match', () => {
  it('accepts legal moves and refuses others with a reason', async () => {
    const { by, matchId, host } = await startedMatch();
    const { state } = await host.match(matchId);
    const send = (c: typeof host, action: GameAction) => c.call('submitAction', { matchId, action });
    expect(code(await send(by.O1, step(state, 5, 1, 'O1')))).toBe('NOT_YOUR_TURN');
    expect(code(await send(by.O1, step(state, 1, 5, 'B1')))).toBe('NOT_YOUR_PAWN');
    expect(code(await send(await client(), step(state, 1, 5)))).toBe('MATCH_NOT_FOUND');
    expect(code(await send(by.B1, step(state, 2, 5)))).toBe('ILLEGAL_MOVE');
    expect(code(await send(by.B1, { type: 'WIN' } as unknown as GameAction))).toBe('MALFORMED_ACTION');
    expect((await host.match(matchId)).state).toEqual(state);

    const good = { ...step(state, 1, 5), winner: 'BLUE', blocksRemaining: { BLUE: 99 } } as GameAction;
    expect(must(await send(by.B1, good))).toMatchObject({ version: 1, duplicate: false });
    const after = (await host.match(matchId)).state;
    expect(after).toMatchObject({ currentPlayer: 'O1', winner: null, blocksRemaining: { BLUE: 16, ORANGE: 16 } });
    expect(code(await send(by.O1, { ...step(after, 5, 1), expectedVersion: 0 }))).toBe('STALE_STATE');
  });

  it('applies a repeated submission once, even when sent in parallel', async () => {
    const { by, matchId, host } = await startedMatch();
    const action = step((await host.match(matchId)).state, 1, 5);
    const replies = await Promise.all([0, 0, 0].map(() => by.B1.call('submitAction', { matchId, action })));
    expect(replies.map((r) => must(r).version)).toEqual([1, 1, 1]);
    expect(replies.filter((r) => !must(r).duplicate)).toHaveLength(1);
    expect((await host.match(matchId)).state.version).toBe(1);
  });

  it('accepts exactly one of two different simultaneous actions', async () => {
    const { by, matchId, host } = await startedMatch();
    const { state } = await host.match(matchId);
    const replies = await Promise.all([step(state, 1, 5), step(state, 0, 4)].map((action) => by.B1.call('submitAction', { matchId, action })));
    expect(replies.map(code).sort()).toEqual(['STALE_STATE', null].sort());
    expect((await host.match(matchId)).state.version).toBe(1);
  });

  it('does not expire a turn early, whatever a client claims', async () => {
    const { matchId, by } = await startedMatch();
    expect(must(await by.O1.call('claimTimeout', { matchId, version: 0 })).applied).toBe(false);
  });

  it('plays through to a result, records history and stats, then allows a rematch', { timeout: 90_000 }, async () => {
    const { by, matchId, host, room } = await startedMatch();
    const rng = createRng(7);
    let m = await host.match(matchId);
    while (m.status === 'ACTIVE') {
      const action = chooseBotAction(m.state, 'CASUAL', rng, `play-${m.state.version}`)!;
      must(await by[action.playerId].call('submitAction', { matchId, action }));
      m = await host.match(matchId);
    }
    expect(m).toMatchObject({ status: 'COMPLETED', endedAt: expect.any(Number) });
    const late = step(m.state, 5, 5);
    expect(code(await by[late.playerId].call('submitAction', { matchId, action: late }))).toBe('MATCH_OVER');

    const moves = await getDocs(query(collection(host.db, 'matches', matchId, 'moves'), orderBy('version')));
    expect(moves.docs.map((d) => d.data().version)).toEqual(Array.from({ length: m.state.version }, (_, i) => i + 1));

    must(await by.O2.call('rematch', { code: room }));
    const lobby = await host.room(room);
    expect(lobby).toMatchObject({ status: 'LOBBY', matchId: null });
    expect(Object.values(lobby.seats).filter((s) => s?.ready)).toHaveLength(1);
  });
});
