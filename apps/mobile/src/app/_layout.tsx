import { BalooChettan2_700Bold } from '@expo-google-fonts/baloo-chettan-2/700Bold';
import { BalooChettan2_800ExtraBold } from '@expo-google-fonts/baloo-chettan-2/800ExtraBold';
import { Manjari_400Regular } from '@expo-google-fonts/manjari/400Regular';
import { Manjari_700Bold } from '@expo-google-fonts/manjari/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProfileProvider } from '../profile';
import { color } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  const [loaded, error] = useFonts({ BalooChettan2_700Bold, BalooChettan2_800ExtraBold, Manjari_400Regular, Manjari_700Bold });
  const ready = loaded || !!error; // system fonts are better than no game
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: color.night }}>
      <StatusBar style="light" />
      <ProfileProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.night }, animation: 'fade' }} />
      </ProfileProvider>
    </SafeAreaProvider>
  );
}
