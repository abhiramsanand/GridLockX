import { PLAYER_IDS, type PlayerId } from '@gridlockx/engine';
import { AVATARS, NAME_MAX, REGION, type Api, type Profile, type Reply } from '@gridlockx/protocol';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as matches from './matches';
import * as rooms from './rooms';

initializeApp();
setGlobalOptions({ region: REGION, maxInstances: 20 });
const db = getFirestore();

type Input = Record<string, unknown>;

/** Requires a caller signed in with Google and turns `data` into a plain record. */
function api<K extends keyof Api>(_name: K, handler: (uid: string, data: Input) => Promise<Reply<Api[K][1]>>) {
  return onCall(async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    if (req.auth.token.firebase.sign_in_provider !== 'google.com') throw new HttpsError('permission-denied', 'Sign in with Google.');
    const data = typeof req.data === 'object' && req.data !== null ? (req.data as Input) : {};
    return handler(req.auth.uid, data);
  });
}
const bad = (what: string) => new HttpsError('invalid-argument', `Invalid ${what}.`);

function asProfile(v: unknown): Profile {
  const p = (v ?? {}) as Partial<Profile>;
  const name = typeof p.name === 'string' ? p.name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME_MAX) : '';
  if (!name) throw bad('name');
  if (!p.avatar || !AVATARS.includes(p.avatar)) throw bad('avatar');
  return { name, avatar: p.avatar };
}
function asCode(v: unknown): string {
  const code = typeof v === 'string' ? v.trim().toUpperCase() : '';
  if (!/^[A-Z2-9]{6}$/.test(code)) throw bad('room code');
  return code;
}
function asId(v: unknown): string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v)) throw bad('id');
  return v;
}
function asSeat(v: unknown): PlayerId {
  if (!PLAYER_IDS.includes(v as PlayerId)) throw bad('seat');
  return v as PlayerId;
}

export const saveProfile = api('saveProfile', (uid, d) => rooms.saveProfile(db, uid, asProfile(d)));
export const createRoom = api('createRoom', (uid, d) => rooms.createRoom(db, uid, asProfile(d.profile)));
export const joinRoom = api('joinRoom', (uid, d) => rooms.joinRoom(db, uid, asCode(d.code), asProfile(d.profile)));
export const changeSeat = api('changeSeat', (uid, d) => rooms.changeSeat(db, uid, asCode(d.code), asSeat(d.seat)));
export const setReady = api('setReady', (uid, d) => rooms.setReady(db, uid, asCode(d.code), d.ready === true));
export const leaveRoom = api('leaveRoom', (uid, d) =>
  rooms.leaveRoom(db, uid, asCode(d.code), d.removeUid === undefined ? uid : asId(d.removeUid)));
export const startMatch = api('startMatch', (uid, d) => rooms.startMatch(db, uid, asCode(d.code)));
export const rematch = api('rematch', (uid, d) => rooms.rematch(db, uid, asCode(d.code)));
export const submitAction = api('submitAction', (uid, d) => matches.submitAction(db, uid, asId(d.matchId), d.action));
export const claimTimeout = api('claimTimeout', (uid, d) => {
  if (!Number.isInteger(d.version)) throw bad('version');
  return matches.expireTurn(db, asId(d.matchId), d.version as number, uid);
});
export const sweep = onSchedule('every 1 minutes', async () => {
  console.log('sweep', await matches.sweep(db));
});
