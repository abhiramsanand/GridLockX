import { randomInt } from 'node:crypto';
import { createMatch, PLAYER_IDS, type PlayerId } from '@gridlockx/engine';
import {
  ROOM_TTL_MS, TURN_MS, type MatchDoc, type Profile, type Reply, type RoomDoc, type RoomSeat, type UserDoc,
} from '@gridlockx/protocol';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { refuse } from './reply';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1
const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const roomRef = (db: Firestore, code: string) => db.collection('rooms').doc(code);
const seatOf = (room: RoomDoc, uid: string) => PLAYER_IDS.find((id) => room.seats[id]?.uid === uid);
const members = (seats: RoomDoc['seats']) => PLAYER_IDS.flatMap((id) => seats[id]?.uid ?? []);

type Change<T> = Reply<T> & { /** New room; null deletes it; absent leaves it alone. */ room?: RoomDoc | null };

/** Reads the room, lets `change` decide, and writes the result, all in one transaction. */
function changeRoom<T extends object>(
  db: Firestore, code: string,
  change: (room: RoomDoc, tx: Transaction) => Promise<Change<T>> | Change<T>,
): Promise<Reply<T>> {
  return db.runTransaction(async (tx) => {
    const ref = roomRef(db, code);
    const room = (await tx.get(ref)).data() as RoomDoc | undefined;
    if (!room || room.expiresAt < Date.now()) return refuse('ROOM_NOT_FOUND', 'No room has that code.');
    const { room: next, ...reply } = await change(room, tx);
    if (next === null) tx.delete(ref);
    else if (next) tx.set(ref, { ...next, memberUids: members(next.seats), expiresAt: Date.now() + ROOM_TTL_MS });
    return reply as Reply<T>;
  });
}

export async function saveProfile(db: Firestore, uid: string, profile: Profile): Promise<Reply<object>> {
  const ref = db.collection('users').doc(uid);
  await db.runTransaction(async (tx) => {
    const stats = ((await tx.get(ref)).data() as UserDoc | undefined)?.stats ?? { played: 0, won: 0 };
    tx.set(ref, { ...profile, stats, updatedAt: Date.now() } satisfies UserDoc);
  });
  return { ok: true };
}

export async function createRoom(db: Firestore, uid: string, profile: Profile): Promise<Reply<{ code: string }>> {
  await saveProfile(db, uid, profile);
  for (;;) {
    const code = newCode();
    const room: RoomDoc = {
      code,
      hostUid: uid,
      status: 'LOBBY',
      seats: { B1: { uid, ...profile, ready: false }, B2: null, O1: null, O2: null },
      memberUids: [uid],
      matchId: null,
      expiresAt: Date.now() + ROOM_TTL_MS,
    };
    try {
      await roomRef(db, code).create(room);
      return { ok: true, code };
    } catch (e) {
      if ((e as { code?: number }).code !== 6 /* ALREADY_EXISTS */) throw e;
    }
  }
}

export async function joinRoom(
  db: Firestore, uid: string, code: string, profile: Profile,
): Promise<Reply<{ code: string; seat: PlayerId }>> {
  await saveProfile(db, uid, profile);
  return changeRoom<{ code: string; seat: PlayerId }>(db, code, (room) => {
    const mine = seatOf(room, uid);
    if (mine) return { ok: true, code, seat: mine }; // rejoining is always fine
    if (room.status !== 'LOBBY') return refuse('ROOM_IN_MATCH', 'That match has already started.');
    const seat = PLAYER_IDS.find((id) => room.seats[id] === null);
    if (!seat) return refuse('ROOM_FULL', 'That room is full.');
    const me: RoomSeat = { uid, ...profile, ready: false };
    return { ok: true, code, seat, room: { ...room, seats: { ...room.seats, [seat]: me } } };
  });
}

export const changeSeat = (db: Firestore, uid: string, code: string, seat: PlayerId): Promise<Reply<object>> =>
  changeRoom<object>(db, code, (room) => {
    const from = seatOf(room, uid);
    if (!from) return refuse('NOT_IN_ROOM', 'You are not in this room.');
    if (from === seat) return { ok: true };
    if (room.status !== 'LOBBY') return refuse('ROOM_IN_MATCH', 'The match has already started.');
    if (room.seats[seat]) return refuse('SEAT_TAKEN', 'Someone is already sitting there.');
    const me = { ...room.seats[from]!, ready: false };
    return { ok: true, room: { ...room, seats: { ...room.seats, [from]: null, [seat]: me } } };
  });

export const setReady = (db: Firestore, uid: string, code: string, ready: boolean): Promise<Reply<object>> =>
  changeRoom<object>(db, code, (room) => {
    const seat = seatOf(room, uid);
    if (!seat) return refuse('NOT_IN_ROOM', 'You are not in this room.');
    if (room.status !== 'LOBBY') return refuse('ROOM_IN_MATCH', 'The match has already started.');
    return { ok: true, room: { ...room, seats: { ...room.seats, [seat]: { ...room.seats[seat]!, ready } } } };
  });

/** Leaves the room, or, for the host, removes someone else from the lobby. */
export const leaveRoom = (db: Firestore, uid: string, code: string, target: string): Promise<Reply<object>> =>
  changeRoom<object>(db, code, async (room, tx) => {
    if (!seatOf(room, uid)) return refuse('NOT_IN_ROOM', 'You are not in this room.');
    if (target !== uid && room.hostUid !== uid) return refuse('NOT_HOST', 'Only the host can remove players.');
    const seat = seatOf(room, target);
    if (!seat) return { ok: true };
    if (await matchRunning(db, tx, room)) return refuse('MATCH_IN_PROGRESS', 'The match is still being played.');
    const seats = { ...room.seats, [seat]: null };
    const left = members(seats);
    if (left.length === 0) return { ok: true, room: null };
    return { ok: true, room: { ...room, seats, hostUid: left.includes(room.hostUid) ? room.hostUid : left[0]! } };
  });

async function matchRunning(db: Firestore, tx: Transaction, room: RoomDoc): Promise<boolean> {
  if (room.status !== 'IN_MATCH' || !room.matchId) return false;
  const match = (await tx.get(db.collection('matches').doc(room.matchId))).data() as MatchDoc | undefined;
  return match?.status === 'ACTIVE';
}

export const startMatch = (db: Firestore, uid: string, code: string): Promise<Reply<{ matchId: string }>> =>
  changeRoom<{ matchId: string }>(db, code, (room, tx) => {
    if (!seatOf(room, uid)) return refuse('NOT_IN_ROOM', 'You are not in this room.');
    if (room.status === 'IN_MATCH' && room.matchId) return { ok: true, matchId: room.matchId };
    if (room.hostUid !== uid) return refuse('NOT_HOST', 'Only the host can start the match.');
    if (!PLAYER_IDS.every((id) => room.seats[id]?.ready)) {
      return refuse('NOT_ALL_READY', 'All four players must be ready.');
    }
    const ref = db.collection('matches').doc();
    const seats = Object.fromEntries(PLAYER_IDS.map((id) => {
      const { uid: seatUid, name, avatar } = room.seats[id]!;
      return [id, { uid: seatUid, name, avatar }];
    })) as MatchDoc['seats'];
    const now = Date.now();
    tx.create(ref, {
      roomCode: code,
      memberUids: members(room.seats),
      seats,
      status: 'ACTIVE',
      state: createMatch(ref.id),
      startedAt: now,
      endedAt: null,
      turnDeadline: now + TURN_MS,
      missed: { B1: 0, B2: 0, O1: 0, O2: 0 },
      idleTurns: 0,
    } satisfies MatchDoc);
    return { ok: true, matchId: ref.id, room: { ...room, status: 'IN_MATCH', matchId: ref.id } };
  });

/** Sends everyone back to the lobby after a match; the caller is marked ready for the next one. */
export const rematch = (db: Firestore, uid: string, code: string): Promise<Reply<object>> =>
  changeRoom<object>(db, code, async (room, tx) => {
    const seat = seatOf(room, uid);
    if (!seat) return refuse('NOT_IN_ROOM', 'You are not in this room.');
    if (await matchRunning(db, tx, room)) return refuse('MATCH_IN_PROGRESS', 'The match is still being played.');
    const reset = room.status === 'IN_MATCH';
    const seats = Object.fromEntries(PLAYER_IDS.map((id) => {
      const s = room.seats[id];
      return [id, s && { ...s, ready: id === seat || (!reset && s.ready) }];
    })) as RoomDoc['seats'];
    return { ok: true, room: { ...room, status: 'LOBBY', matchId: null, seats } };
  });
