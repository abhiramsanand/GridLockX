import { get, onValue, ref, set } from 'firebase/database';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, closeAll, startedMatch, type Client } from './clients';

let game: Awaited<ReturnType<typeof startedMatch>>;
let outsider: Client;
beforeAll(async () => { [game, outsider] = await Promise.all([startedMatch(), client()]); });
afterAll(closeAll);
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });

describe('firestore rules', () => {
  it('never let a player write authoritative data', async () => {
    const { db, uid } = game.by.B1;
    await denied(updateDoc(doc(db, 'matches', game.matchId), { 'state.winner': 'BLUE' }));
    await denied(setDoc(doc(db, 'matches', game.matchId, 'moves', 'x'), { version: 1 }));
    await denied(deleteDoc(doc(db, 'matches', game.matchId)));
    await denied(updateDoc(doc(db, 'rooms', game.room), { hostUid: uid }));
    await denied(setDoc(doc(db, 'users', uid), { stats: { played: 1, won: 999 } }));
    await denied(setDoc(doc(db, 'matches', 'mine'), { memberUids: [uid] }));
  });
  it('let members read, and nobody else', async () => {
    expect((await getDoc(doc(game.by.O2.db, 'matches', game.matchId))).exists()).toBe(true);
    await denied(getDoc(doc(outsider.db, 'matches', game.matchId)));
    await denied(getDocs(collection(outsider.db, 'matches', game.matchId, 'moves')));
    await denied(getDoc(doc(outsider.db, 'rooms', game.room)));
    await denied(getDocs(collection(outsider.db, 'rooms')));
    await denied(getDoc(doc(outsider.db, 'users', game.host.uid)));
  });
});

describe('presence rules', () => {
  it('let players publish only their own presence, for others to see', async () => {
    const { rtdb, uid } = game.by.B1;
    await set(ref(rtdb, `presence/${uid}/connections/c1`), true);
    const seen = await new Promise((resolve) => {
      onValue(ref(game.by.O1.rtdb, `presence/${uid}/connections`), (s) => s.exists() && resolve(s.val()));
    });
    expect(seen).toEqual({ c1: true });
    await expect(set(ref(outsider.rtdb, `presence/${uid}/connections/c1`), null)).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(set(ref(rtdb, `presence/${uid}/connections/c2`), 'x')).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(get(ref(outsider.rtdb, 'presence'))).rejects.toThrow(/permission/i);
  });
});

it('only Google accounts are accepted', async () => {
  const guest = await client('Guest', 'anonymous');
  await expect(guest.call('createRoom', { profile: guest.profile })).rejects.toMatchObject({ code: 'functions/permission-denied' });
  await denied(getDoc(doc(guest.db, 'users', guest.uid)));
  await expect(set(ref(guest.rtdb, `presence/${guest.uid}/connections/c1`), true)).rejects.toThrow(/PERMISSION_DENIED/i);
});
