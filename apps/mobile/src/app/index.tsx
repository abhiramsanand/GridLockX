import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { onlineConfigured } from '../online/firebase';
import { useMyStats, useUid } from '../online/hooks';
import { useProfile } from '../profile';
import { color } from '../theme';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { Kasavu, Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

export default function Home() {
  const router = useRouter();
  const { profile, lastRoom } = useProfile();
  const stats = useMyStats();
  const signedIn = useUid() !== null;
  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel={`Your profile, ${profile.name}`} onPress={() => router.push('/profile')} style={s.profile}>
        <Avatar id={profile.avatar} size={46} ring={color.gold} />
        <View style={{ flex: 1 }}>
          <Txt v="label" numberOfLines={1}>{profile.name}</Txt>
          <Txt v="small" c={color.muted}>
            {stats && stats.played > 0 ? `${stats.won} won of ${stats.played} online` : signedIn || !onlineConfigured ? 'No online matches yet' : 'Tap to sign in'}
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt v="label" c={color.gold}>Unranked</Txt>
          <Txt v="small" c={color.muted}>Rankings are coming</Txt>
        </View>
      </Pressable>

      <View style={s.hero}>
        <Logo size={190} />
        <View style={{ alignSelf: 'stretch', gap: 8, alignItems: 'center' }}>
          <Txt v="display" style={s.name} accessibilityRole="header">GridLockX</Txt>
          <View style={{ width: 210 }}><Kasavu /></View>
          <Txt c={color.muted} style={{ textAlign: 'center' }}>Cross the board together. Wall off the rest.</Txt>
        </View>
      </View>

      <View style={{ gap: 12 }}>
        {lastRoom && onlineConfigured && (
          <Button label={`Return to room ${lastRoom}`} onPress={() => router.push({ pathname: '/room/[code]', params: { code: lastRoom } })} />
        )}
        <Button label="Play now" kind="primary" onPress={() => router.push('/play')} style={{ minHeight: 60 }} />
        <Button label="Play with friends" onPress={() => router.push('/friends')} />
        <Button label="How to play" kind="quiet" onPress={() => router.push('/how-to-play')} />
      </View>
    </Screen>
  );
}
const s = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.surface, borderRadius: 16, padding: 12 },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingVertical: 20 },
  name: { fontSize: 42, lineHeight: 50 },
});
