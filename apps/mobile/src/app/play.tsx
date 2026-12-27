import { PLAYER_IDS, teamOf, type PlayerId } from '@gridlockx/engine';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SeatKind } from '../match/session';
import { useProfile } from '../profile';
import { color, team as teams } from '../theme';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';
import { localSeats } from '../match/localSeats';

const KINDS: { kind: SeatKind; label: string }[] = [
  { kind: 'HUMAN', label: 'Person' }, { kind: 'CASUAL', label: 'Easy bot' }, { kind: 'SHARP', label: 'Sharp bot' },
];

export default function Play() {
  const router = useRouter();
  const { profile } = useProfile();
  const [kinds, setKinds] = useState<Record<PlayerId, SeatKind>>({ B1: 'HUMAN', B2: 'SHARP', O1: 'CASUAL', O2: 'CASUAL' });
  const seats = localSeats(kinds, profile);
  const people = PLAYER_IDS.filter((p) => kinds[p] === 'HUMAN').length;
  return (
    <Screen title="Play on this phone" footer={
      <Button label="Start match" kind="primary" onPress={() => router.replace({ pathname: '/local', params: kinds })} />
    }>
      <Txt c={color.muted}>
        {people > 1 ? `${people} people will share this phone and pass it round.` : people === 1 ? 'You and three bots. Change any seat to a person to share the phone.' : 'All bots. Sit back and watch.'}
      </Txt>
      {(['B1', 'B2', 'O1', 'O2'] as const).map((id) => {
        const t = teams[teamOf(id)];
        return (
          <View key={id} style={[s.seat, { borderColor: t.main }]}>
            <View style={s.who}>
              <Avatar id={seats[id].avatar} size={40} ring={t.main} />
              <View style={{ flex: 1 }}>
                <Txt v="label">{seats[id].name}</Txt>
                <Txt v="small" c={t.light}>{t.name} player {id[1]}</Txt>
              </View>
            </View>
            <View style={s.kinds} accessibilityRole="radiogroup">
              {KINDS.map(({ kind, label }) => {
                const on = kinds[id] === kind;
                return (
                  <Pressable key={kind} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${t.name} player ${id[1]}: ${label}`}
                    onPress={() => setKinds({ ...kinds, [id]: kind })} style={[s.kind, on && { backgroundColor: t.main }]}>
                    <Txt v="strong" c={on ? color.night : color.muted}>{label}</Txt>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </Screen>
  );
}
const s = StyleSheet.create({
  seat: { backgroundColor: color.surface, borderRadius: 16, borderLeftWidth: 4, padding: 12, gap: 10 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kinds: { flexDirection: 'row', backgroundColor: color.night, borderRadius: 12, padding: 4 },
  kind: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
