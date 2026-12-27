import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { call, onlineConfigured } from '../online/firebase';
import { useProfile } from '../profile';
import { color, font } from '../theme';
import { RequireGoogle } from '../ui/GoogleSignIn';
import { Button } from '../ui/Button';
import { Kasavu, Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

export default function FriendsRoute() {
  return <RequireGoogle title="Play with friends"><Friends /></RequireGoogle>;
}

function Friends() {
  const router = useRouter();
  const invited = useLocalSearchParams<{ code?: string }>().code ?? '';
  const { profile, setLastRoom } = useProfile();
  const [code, setCode] = useState(clean(invited));
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!onlineConfigured) {
    return (
      <Screen title="Play with friends">
        <Txt v="title">Online play is not set up in this build</Txt>
        <Txt c={color.muted}>It needs a Firebase project or the local emulators; the README explains both. You can still share this phone.</Txt>
        <Button label="Play on this phone" kind="primary" onPress={() => router.replace('/play')} />
      </Screen>
    );
  }
  const enter = async (kind: 'create' | 'join') => {
    setBusy(kind);
    setError(null);
    const reply = kind === 'create' ? await call('createRoom', { profile }) : await call('joinRoom', { code, profile });
    setBusy(null);
    if (!reply.ok) return setError(reply.error.message);
    setLastRoom(reply.code);
    router.replace({ pathname: '/room/[code]', params: { code: reply.code } });
  };
  return (
    <Screen title="Play with friends">
      <View style={s.card}>
        <Txt v="title">Create a room</Txt>
        <Txt c={color.muted}>You get a code to send to three friends.</Txt>
        <Button label="Create room" kind="primary" busy={busy === 'create'} disabled={busy !== null} onPress={() => enter('create')} />
      </View>
      <Kasavu />
      <View style={s.card}>
        <Txt v="title">Join a room</Txt>
        <TextInput
          accessibilityLabel="Room code" value={code} onChangeText={(t) => setCode(clean(t))} placeholder="ABC234" placeholderTextColor={color.line}
          autoCapitalize="characters" autoCorrect={false} maxLength={6} style={s.input} onSubmitEditing={() => code.length === 6 && enter('join')}
        />
        <Button label="Join room" busy={busy === 'join'} disabled={busy !== null || code.length !== 6} onPress={() => enter('join')} />
      </View>
      {error && <Txt c={color.bad} accessibilityLiveRegion="assertive">{error}</Txt>}
    </Screen>
  );
}
const clean = (t: string) => t.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: 16, padding: 18, gap: 12 },
  input: {
    fontFamily: font.display, fontSize: 30, letterSpacing: 8, color: color.cream, textAlign: 'center', height: 64,
    backgroundColor: color.night, borderRadius: 12, borderWidth: 1, borderColor: color.line,
  },
});
