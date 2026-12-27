import { PLAYER_IDS, type PlayerId } from '@gridlockx/engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { localSeats } from '../match/localSeats';
import { MatchView } from '../match/MatchView';
import type { SeatKind } from '../match/session';
import { useLocalMatch } from '../match/useLocalMatch';
import { useProfile } from '../profile';

const asKind = (v: unknown): SeatKind => (v === 'HUMAN' || v === 'SHARP' ? v : 'CASUAL');

export default function LocalMatch() {
  const router = useRouter();
  const { profile } = useProfile();
  const { B1, B2, O1, O2 } = useLocalSearchParams<Record<PlayerId, string>>();
  const [paused, setPaused] = useState(false);
  const kinds = useMemo(() => {
    const given = { B1, B2, O1, O2 };
    return Object.fromEntries(PLAYER_IDS.map((p) => [p, asKind(given[p])])) as Record<PlayerId, SeatKind>;
  }, [B1, B2, O1, O2]);
  const seats = useMemo(() => localSeats(kinds, profile), [kinds, profile]);
  const session = useLocalMatch(kinds, seats, paused);
  return (
    <MatchView session={session} onExit={() => router.replace('/')} onMenu={setPaused}
      leaveNote="The match is paused. If you leave, it will not be saved." />
  );
}
