import { PLAYER_IDS, type PlayerId } from '@gridlockx/engine';
import type { AvatarId, Profile } from '@gridlockx/protocol';
import type { SeatKind, SeatView } from './session';

const BOTS: Record<PlayerId, Profile> = {
  B1: { name: 'Kuttan', avatar: 'drum' }, B2: { name: 'Ammu', avatar: 'lotus' },
  O1: { name: 'Unni', avatar: 'palm' }, O2: { name: 'Thankam', avatar: 'lamp' },
};
const GUESTS: AvatarId[] = ['parasol', 'drum', 'palm', 'lamp'];

/** The first person is the profile owner; the others are guests. */
export function localSeats(kinds: Record<PlayerId, SeatKind>, profile: Profile): Record<PlayerId, SeatView> {
  let people = 0;
  return Object.fromEntries(PLAYER_IDS.map((id, i) => {
    if (kinds[id] !== 'HUMAN') return [id, { ...BOTS[id], kind: 'BOT' }];
    people++;
    return [id, people === 1 ? { ...profile, kind: 'HUMAN' } : { name: `Guest ${people}`, avatar: GUESTS[i], kind: 'HUMAN' }];
  })) as Record<PlayerId, SeatView>;
}
