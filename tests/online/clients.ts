import type { GameAction, GameState, PlayerId } from '@gridlockx/engine';
import { REGION, type Api, type MatchDoc, type Reply, type RoomDoc } from '@gridlockx/protocol';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInAnonymously, signInWithCredential } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

/** Real client SDKs against the emulators: the same path the app uses. */
const apps: FirebaseApp[] = [];
let n = 0;

export async function client(name = `P${n}`, provider: 'google' | 'anonymous' = 'google') {
  const projectId = 'demo-gridlockx';
  const app = initializeApp({ projectId, apiKey: 'demo', databaseURL: `http://127.0.0.1:9000?ns=${projectId}-default-rtdb` }, `c${n++}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const rtdb = getDatabase(app);
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
  const functions = getFunctions(app, REGION);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  // The auth emulator accepts an unsigned Google token, given as plain JSON.
  const sub = `${process.pid}-${n}-${name}`;
  const { user } = provider === 'anonymous' ? await signInAnonymously(auth)
    : await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true })));
  const call = async <K extends keyof Api>(fn: K, data: Api[K][0]): Promise<Reply<Api[K][1]>> =>
    (await httpsCallable(functions, fn)(data)).data as Reply<Api[K][1]>;
  return {
    uid: user.uid, db, rtdb, functions, call,
    profile: { name, avatar: 'boat' as const },
    room: async (code: string) => (await getDoc(doc(db, 'rooms', code))).data() as RoomDoc,
    match: async (id: string) => (await getDoc(doc(db, 'matches', id))).data() as MatchDoc,
  };
}
export type Client = Awaited<ReturnType<typeof client>>;
export const closeAll = () => Promise.all(apps.splice(0).map(deleteApp));

export function must<T>(r: Reply<T>): { ok: true } & T {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r;
}
export const code = (r: Reply<unknown>) => (r.ok ? null : r.error.code);

/** Four seated, ready players in a started match. */
export async function startedMatch() {
  const all = await Promise.all([client(), client(), client(), client()]);
  const host = all[0]!;
  const room = must(await host.call('createRoom', { profile: host.profile })).code;
  for (const c of all.slice(1)) must(await c.call('joinRoom', { code: room, profile: c.profile }));
  for (const c of all) must(await c.call('setReady', { code: room, ready: true }));
  const { matchId } = must(await host.call('startMatch', { code: room }));
  const { seats } = await host.match(matchId);
  const by = Object.fromEntries(
    Object.entries(seats).map(([id, s]) => [id, all.find((c) => c.uid === s.uid)!]),
  ) as Record<PlayerId, Client>;
  return { all, host, room, matchId, by };
}

let a = 0;
export const step = (s: GameState, row: number, col: number, playerId = s.currentPlayer): GameAction =>
  ({ type: 'MOVE', playerId, expectedVersion: s.version, actionId: `act-${process.pid}-${a++}`, to: { row, col } });
