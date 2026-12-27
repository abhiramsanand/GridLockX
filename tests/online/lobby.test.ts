import { afterAll, describe, expect, it } from 'vitest';
import { client, closeAll, code, must, startedMatch } from './clients';

afterAll(closeAll);

const roomOf = async (size: number) => {
  const all = await Promise.all(Array.from({ length: size }, () => client()));
  const room = must(await all[0]!.call('createRoom', { profile: all[0]!.profile })).code;
  for (const c of all.slice(1)) must(await c.call('joinRoom', { code: room, profile: c.profile }));
  return { all, room };
};

describe('lobby', () => {
  it('gives the last seat to exactly one of several simultaneous joiners', async () => {
    const { all, room } = await roomOf(3);
    const rivals = await Promise.all([client(), client(), client()]);
    const replies = await Promise.all(rivals.map((c) => c.call('joinRoom', { code: room, profile: c.profile })));
    expect(replies.map(code).sort()).toEqual(['ROOM_FULL', 'ROOM_FULL', null].sort());
    const { memberUids, seats } = await all[0]!.room(room);
    expect(new Set(memberUids).size).toBe(4);
    expect(Object.values(seats).every(Boolean)).toBe(true);
  });
  it('lets a member rejoin and keeps their seat', async () => {
    const { all, room } = await roomOf(2);
    const again = must(await all[1]!.call('joinRoom', { code: room.toLowerCase(), profile: all[1]!.profile }));
    expect((await all[1]!.room(room)).seats[again.seat]?.uid).toBe(all[1]!.uid);
    expect((await all[1]!.room(room)).memberUids).toHaveLength(2);
  });
  it('will not start until four players are ready, or for anyone but the host', async () => {
    const { all, room } = await roomOf(4);
    for (const c of all.slice(0, 3)) must(await c.call('setReady', { code: room, ready: true }));
    expect(code(await all[0]!.call('startMatch', { code: room }))).toBe('NOT_ALL_READY');
    must(await all[3]!.call('setReady', { code: room, ready: true }));
    expect(code(await all[1]!.call('startMatch', { code: room }))).toBe('NOT_HOST');
    const [a, b] = await Promise.all([0, 0].map(() => all[0]!.call('startMatch', { code: room })));
    expect(must(a!).matchId).toBe(must(b!).matchId); // a double tap starts one match
  });
  it('moves seats, removes players and hands over the host', async () => {
    const { all: [host, guest, third], room } = await roomOf(3);
    must(await guest!.call('changeSeat', { code: room, seat: 'O2' }));
    expect(code(await third!.call('changeSeat', { code: room, seat: 'O2' }))).toBe('SEAT_TAKEN');
    expect(code(await guest!.call('leaveRoom', { code: room, removeUid: third!.uid }))).toBe('NOT_HOST');
    must(await host!.call('leaveRoom', { code: room, removeUid: third!.uid }));
    must(await host!.call('leaveRoom', { code: room }));
    expect(await guest!.room(room)).toMatchObject({ hostUid: guest!.uid, memberUids: [guest!.uid] });
  });
  it('rejects unknown codes, late joiners and bad input', async () => {
    const c = await client();
    expect(code(await c.call('joinRoom', { code: 'ZZZZZZ', profile: c.profile }))).toBe('ROOM_NOT_FOUND');
    await expect(c.call('createRoom', { profile: { name: '  ', avatar: 'boat' } })).rejects.toMatchObject({ code: 'functions/invalid-argument' });
    const { room, host } = await startedMatch();
    expect(code(await c.call('joinRoom', { code: room, profile: c.profile }))).toBe('ROOM_IN_MATCH');
    expect(code(await host.call('rematch', { code: room }))).toBe('MATCH_IN_PROGRESS');
    expect(code(await host.call('leaveRoom', { code: room }))).toBe('MATCH_IN_PROGRESS');
  });
});
