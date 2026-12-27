import { AVATARS, NAME_MAX } from '@gridlockx/protocol';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { signOutOfGoogle, useAccount } from '../online/auth';
import { onlineConfigured } from '../online/firebase';
import { useProfile } from '../profile';
import { color, font } from '../theme';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { GoogleButton } from '../ui/GoogleSignIn';
import { Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

export default function ProfileScreen() {
  const router = useRouter();
  const { profile, saveProfile, setLastRoom } = useProfile();
  const account = useAccount();
  const [name, setName] = useState(profile.name);
  useEffect(() => setName(profile.name), [profile.name]);
  const [avatar, setAvatar] = useState(profile.avatar);
  return (
    <Screen title="Your profile" footer={
      <Button label="Save" kind="primary" disabled={!name.trim()} onPress={() => {
        saveProfile({ name: name.trim(), avatar });
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }} />
    }>
      <Txt v="label">Name</Txt>
      <TextInput accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={NAME_MAX} style={s.input} selectTextOnFocus />
      <Txt v="label">Picture</Txt>
      <View style={s.grid} accessibilityRole="radiogroup">
        {AVATARS.map((a) => (
          <Pressable key={a} accessibilityRole="radio" accessibilityLabel={a} accessibilityState={{ checked: a === avatar }} onPress={() => setAvatar(a)}
            style={[s.option, a === avatar && { borderColor: color.gold, backgroundColor: color.raised }]}>
            <Avatar id={a} size={72} ring={a === avatar ? color.gold : color.line} />
          </Pressable>
        ))}
      </View>
      {onlineConfigured && account.status !== 'LOADING' && (
        <View style={s.account}>
          <Txt v="label">Google account</Txt>
          {account.status === 'IN' ? (
            <>
              <Txt c={color.muted}>{account.email ?? 'Signed in'}. Only you can see this.</Txt>
              <Button label="Sign out" onPress={() => {
                setLastRoom(null);
                signOutOfGoogle().catch((e) => console.warn('Sign-out failed', e));
              }} />
            </>
          ) : (
            <>
              <Txt c={color.muted}>Sign in to play online. Bots and phone sharing need no account.</Txt>
              <GoogleButton />
            </>
          )}
        </View>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  account: { backgroundColor: color.surface, borderRadius: 16, padding: 16, gap: 10 },
  input: { fontFamily: font.title, fontSize: 20, color: color.cream, backgroundColor: color.surface, borderRadius: 12, borderWidth: 1, borderColor: color.line, height: 56, paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  option: { width: '31%', aspectRatio: 1, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
});
