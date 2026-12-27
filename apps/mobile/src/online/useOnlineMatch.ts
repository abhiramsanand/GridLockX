import { PLAYER_IDS, type PlayerId } from '@gridlockx/engine';
import { TIMEOUT_GRACE_MS, type MatchDoc } from '@gridlockx/protocol';
import { useEffect, useMemo } from 'react';
import type { MatchSession, SeatView } from '../match/session';
import { call } from './firebase';
import { useConnection, useLiveDoc, usePresence, useUid } from './hooks';

const newActionId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export type OnlineMatch = { status: 'LOADING' } | { status: 'GONE' } | { status: 'READY'; session: MatchSession };

/** A match held by the server. This device shows it and asks; it never decides. */
export function useOnlineMatch(matchId: string, rematch: (roomCode: string) => void): OnlineMatch {
  const uid = useUid();
  const live = useLiveDoc<MatchDoc>(`matches/${matchId}`);
  const { connected, offset } = useConnection(uid);
  const match = live.status === 'READY' ? live.data : null;
  const presence = usePresence(match?.memberUids ?? []);
  const deadline = match && match.status === 'ACTIVE' ? match.turnDeadline - offset : null;
  const version = match?.state.version ?? 0;

  // Whoever is still here asks the server to expire a stalled turn. The server checks its own
  // clock, so asking early, late or several times is harmless.
  useEffect(() => {
    if (deadline === null || !connected) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = (wait: number) => {
      timer = setTimeout(() => {
        void call('claimTimeout', { matchId, version });
        arm(5_000);
      }, wait);
    };
    arm(Math.max(0, deadline - Date.now()) + TIMEOUT_GRACE_MS + 200 + Math.random() * 800);
    return () => clearTimeout(timer);
  }, [connected, deadline, matchId, version]);

  return useMemo<OnlineMatch>(() => {
    if (live.status === 'GONE') return { status: 'GONE' };
    if (!match || !uid) return { status: 'LOADING' };
    const { state } = match;
    const self = PLAYER_IDS.find((p) => match.seats[p].uid === uid) ?? null;
    const seats = Object.fromEntries(PLAYER_IDS.map((p) => {
      const { name, avatar, uid: seatUid } = match.seats[p];
      return [p, { name, avatar, kind: p === self ? 'HUMAN' : 'REMOTE', online: p === self ? connected : presence[seatUid] ?? true }];
    })) as Record<PlayerId, SeatView>;
    return {
      status: 'READY',
      session: {
        state, seats, self, deadline, connected,
        acting: match.status === 'ACTIVE' && self === state.currentPlayer ? self : null,
        play: async (choice) => {
          if (!self) return { code: 'NOT_IN_ROOM', message: 'You are not in this match.' };
          const reply = await call('submitAction', {
            matchId, action: { ...choice, playerId: self, expectedVersion: state.version, actionId: newActionId() },
          });
          return reply.ok ? null : reply.error;
        },
        startedAt: match.startedAt,
        endedAt: match.endedAt,
        rematch: () => rematch(match.roomCode),
      },
    };
  }, [connected, deadline, live.status, match, matchId, presence, rematch, uid]);
}
