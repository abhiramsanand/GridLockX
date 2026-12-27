import { ABANDON_AFTER, AWAY_TURN_MS, TURN_MS } from '@gridlockx/protocol';
import { afterAll, describe, expect, it } from 'vitest';
import { sweep } from '../../functions/src/matches';
import { adminDb } from '../../functions/src/testing';
import { closeAll, code, must, startedMatch, step } from './clients';

afterAll(closeAll);
const admin = adminDb('demo-gridlockx');
/** Winds the server-side deadline back instead of waiting a minute. */
const runOut = (matchId: string) => admin.collection('matches').doc(matchId).update({ turnDeadline: Date.now() - 5_000 });

describe('a player disconnects during their turn', () => {
  it('any player can claim the expired turn, once', async () => {
    const { matchId, by, host } = await startedMatch();
    await runOut(matchId);
    const claims = await Promise.all([by.O1, by.O2, by.B2].map((c) => c.call('claimTimeout', { matchId, version: 0 })));
    expect(claims.filter((c) => must(c).applied)).toHaveLength(1);
    const m = await host.match(matchId);
    expect(m.state).toMatchObject({ version: 1, currentPlayer: 'O1', lastEntry: { playerId: 'B1', timeout: true } });
    expect(m).toMatchObject({ missed: { B1: 1 }, idleTurns: 1 });
  });

  it('shortens the clock for someone who stays away, and restores it when they return', async () => {
    const { matchId, by, host } = await startedMatch();
    const others = { O1: [5, 1], B2: [10, 6], O2: [6, 10] } as const;
    const others2 = { O1: [5, 2], B2: [9, 6], O2: [6, 9] } as const;
    for (const round of [others, others2]) {
      await runOut(matchId);
      must(await by.O1.call('claimTimeout', { matchId, version: (await host.match(matchId)).state.version }));
      for (const id of ['O1', 'B2', 'O2'] as const) {
        const { state } = await host.match(matchId);
        must(await by[id].call('submitAction', { matchId, action: step(state, ...round[id]) }));
      }
    }
    const away = await host.match(matchId);
    expect(away.state.currentPlayer).toBe('B1');
    expect(away.turnDeadline - Date.now()).toBeLessThanOrEqual(AWAY_TURN_MS);
    // Reconnecting needs nothing special: read the match and play.
    const { row, col } = away.state.players.B1.position;
    must(await by.B1.call('submitAction', { matchId, action: step(away.state, row, col - 1) }));
    const back = await host.match(matchId);
    expect(back.missed.B1).toBe(0);
    expect(back.turnDeadline - Date.now()).toBeGreaterThan(TURN_MS / 2);
  });

  it('the sweeper plays on when nobody is connected and finally abandons the match', async () => {
    const { matchId, host, by, room } = await startedMatch();
    for (let i = 0; i < ABANDON_AFTER; i++) {
      await runOut(matchId);
      await sweep(admin);
    }
    const m = await host.match(matchId);
    expect(m).toMatchObject({ status: 'ABANDONED', state: { status: 'ABANDONED', winner: null } });
    expect(code(await by.B1.call('submitAction', { matchId, action: step(m.state, 5, 5, 'B1') }))).toBe('MATCH_OVER');
    must(await host.call('rematch', { code: room }));
  });

  it('the sweeper deletes expired rooms', async () => {
    const { host, room } = await startedMatch();
    await admin.collection('rooms').doc(room).update({ expiresAt: 1 });
    expect((await sweep(admin)).roomsDeleted).toBeGreaterThanOrEqual(1);
    expect(code(await host.call('startMatch', { code: room }))).toBe('ROOM_NOT_FOUND');
  });
});
