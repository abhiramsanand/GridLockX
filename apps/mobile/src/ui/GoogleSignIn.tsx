import { NAME_MAX } from '@gridlockx/protocol';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { signInWithGoogle, useAccount } from '../online/auth';
import { onlineConfigured } from '../online/firebase';
import { DEFAULT_NAME, useProfile } from '../profile';
import { color } from '../theme';
import { Logo } from './Logo';
import { Screen } from './Screen';
import { Txt } from './Txt';

export function GoogleButton() {
  const { profile, saveProfile } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const press = async () => {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    setBusy(false);
    if (!result.ok) return setError(result.message);
    // Suggest a first name, but never replace one the player chose.
    const first = result.name?.trim().split(/\s+/)[0]?.slice(0, NAME_MAX);
    if (first && profile.name === DEFAULT_NAME) saveProfile({ ...profile, name: first });
  };
  return (
    <View style={{ gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={press}
        style={({ pressed }) => [s.button, pressed && { opacity: 0.85 }]}>
        {busy ? <ActivityIndicator color="#1F1F1F" /> : <GoogleMark />}
        <Txt v="label" c="#1F1F1F">Continue with Google</Txt>
      </Pressable>
      {error && <Txt c={color.bad} accessibilityLiveRegion="assertive">{error}</Txt>}
    </View>
  );
}

/** Shows `children` only to signed-in players. */
export function RequireGoogle({ title, children }: { title: string; children: ReactNode }) {
  const account = useAccount();
  if (!onlineConfigured || account.status === 'IN') return children;
  if (account.status === 'LOADING') return <Screen title={title}><Txt c={color.muted}>Checking your account…</Txt></Screen>;
  return (
    <Screen title={title}>
      <View style={s.intro}>
        <Logo size={130} />
        <Txt v="title" style={{ textAlign: 'center' }}>Sign in to play online</Txt>
        <Txt c={color.muted} style={{ textAlign: 'center' }}>
          Your Google account keeps your seat if you lose connection, and saves your results. Other players see only the name and picture you choose here.
        </Txt>
      </View>
      <GoogleButton />
    </Screen>
  );
}

const GoogleMark = () => (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
);

const s = StyleSheet.create({
  button: { minHeight: 54, borderRadius: 14, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  intro: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 24 },
});
