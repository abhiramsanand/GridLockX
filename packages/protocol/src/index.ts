import type { ErrorCode, GameAction, GameState, HistoryEntry, PlayerId } from '@gridlockx/engine';

export const REGION = 'asia-south1';

/** Turn clock and reconnection policy. Explained in docs/ARCHITECTURE.md. */
export const TURN_MS = 60_000;
/** Shorter clock for a player who has already missed AWAY_AFTER turns in a row. */
export const AWAY_TURN_MS = 15_000;
export const AWAY_AFTER = 2;
/** Slack before a client may claim a timeout, so a last-second move still lands. */
export const TIMEOUT_GRACE_MS = 1_500;
/** The match is abandoned after this many expired turns in a row (two full rounds). */
export const ABANDON_AFTER = 8;
export const ROOM_TTL_MS = 6 * 60 * 60_000;

export const NAME_MAX = 16;
export const AVATARS = ['boat', 'lamp', 'palm', 'parasol', 'lotus', 'drum'] as const;
export type AvatarId = (typeof AVATARS)[number];

export interface Profile {
  name: string;
  avatar: AvatarId;
}

/** users/{uid} */
export interface UserDoc extends Profile {
  stats: { played: number; won: number };
  updatedAt: number;
}

export interface Seat extends Profile {
  uid: string;
}
export interface RoomSeat extends Seat {
  ready: boolean;
}

/** rooms/{code} */
export interface RoomDoc {
  code: string;
  hostUid: string;
  status: 'LOBBY' | 'IN_MATCH';
  seats: Record<PlayerId, RoomSeat | null>;
  memberUids: string[];
  matchId: string | null;
  expiresAt: number;
}

/** matches/{matchId}. `state.history` is always empty here; see the moves subcollection. */
export interface MatchDoc {
  roomCode: string;
  memberUids: string[];
  seats: Record<PlayerId, Seat>;
  status: GameState['status'];
  state: GameState;
  startedAt: number;
  endedAt: number | null;
  turnDeadline: number;
  /** Consecutive turns missed by each player. */
  missed: Record<PlayerId, number>;
  /** Consecutive expired turns across the whole match. */
  idleTurns: number;
}

/** matches/{matchId}/moves/{actionId} */
export interface MoveDoc {
  version: number;
  /** null when the clock acted. */
  uid: string | null;
  entry: HistoryEntry;
  at: number;
}

export type LobbyErrorCode =
  | 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'SEAT_TAKEN' | 'ROOM_IN_MATCH' | 'NOT_IN_ROOM' | 'NOT_HOST'
  | 'NOT_ALL_READY' | 'MATCH_NOT_FOUND' | 'MATCH_IN_PROGRESS' | 'NOT_YOUR_PAWN';

export type Reply<T> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: ErrorCode | LobbyErrorCode; message: string; players?: PlayerId[] } };

/** Every callable function: request and successful reply. */
export interface Api {
  saveProfile: [Profile, object];
  createRoom: [{ profile: Profile }, { code: string }];
  joinRoom: [{ code: string; profile: Profile }, { code: string; seat: PlayerId }];
  changeSeat: [{ code: string; seat: PlayerId }, object];
  setReady: [{ code: string; ready: boolean }, object];
  leaveRoom: [{ code: string; removeUid?: string }, object];
  startMatch: [{ code: string }, { matchId: string }];
  rematch: [{ code: string }, object];
  submitAction: [{ matchId: string; action: GameAction }, { version: number; duplicate: boolean }];
  claimTimeout: [{ matchId: string; version: number }, { applied: boolean }];
}
