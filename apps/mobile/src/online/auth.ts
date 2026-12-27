import { GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { firebase, onlineConfigured } from './firebase';

/** Google is the only way in. Offline play never asks for an account. */
export type Account = { status: 'LOADING' } | { status: 'OUT' } | { status: 'IN'; uid: string; email: string | null };

const OUT: Account = { status: 'OUT' };
let account: Account = onlineConfigured ? { status: 'LOADING' } : OUT;
const listeners = new Set<() => void>();
let watching = false;

function watch() {
  if (watching || !onlineConfigured) return;
  watching = true;
  onAuthStateChanged(firebase().auth, (user) => {
    const google = user?.providerData.some((p) => p.providerId === GoogleAuthProvider.PROVIDER_ID);
    account = user && google ? { status: 'IN', uid: user.uid, email: user.email } : OUT;
    listeners.forEach((l) => l());
  });
}

export const useAccount = (): Account => useSyncExternalStore((l) => {
  listeners.add(l);
  watch();
  return () => listeners.delete(l);
}, () => account, () => account);

export type SignInResult = { ok: true; name: string | null } | { ok: false; message: string | null };

/** `message` is null when the player simply closed the Google window. */
export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    const user = Platform.OS === 'web' ? await webSignIn() : await nativeSignIn();
    return user ? { ok: true, name: user.displayName } : { ok: false, message: null };
  } catch (e) {
    const code = String((e as { code?: unknown }).code ?? '');
    if (CLOSED.has(code)) return { ok: false, message: null };
    console.warn('Google sign-in failed', e);
    return { ok: false, message: MESSAGES[code] ?? (e instanceof SetupError ? e.message : 'Google sign-in did not work. Please try again.') };
  }
}

export async function signOutOfGoogle(): Promise<void> {
  await signOut(firebase().auth);
  if (Platform.OS !== 'web') await googleModule().GoogleSignin.signOut();
}

async function webSignIn(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return (await signInWithPopup(firebase().auth, provider)).user;
}

async function nativeSignIn(): Promise<User | null> {
  const { GoogleSignin } = googleModule();
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new SetupError('Google sign-in is not set up in this build: the web client ID is missing.');
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const reply = await GoogleSignin.signIn();
  if (reply.type !== 'success') return null;
  if (!reply.data.idToken) throw new SetupError('Google did not confirm your account. Please try again.');
  return (await signInWithCredential(firebase().auth, GoogleAuthProvider.credential(reply.data.idToken))).user;
}

class SetupError extends Error {}

/** Loaded only when used: Expo Go does not contain it, and importing it there would stop the whole app. */
function googleModule(): typeof import('@react-native-google-signin/google-signin') {
  try {
    return require('@react-native-google-signin/google-signin');
  } catch {
    throw new SetupError('Expo Go cannot sign in with Google. Use the installed GridLockX app or the web version.');
  }
}

const CLOSED = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled', 'SIGN_IN_CANCELLED']);
const MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this page and try again.',
  'auth/unauthorized-domain': 'This web address is not allowed to sign in yet. Add it under Authorized domains in Firebase.',
  'auth/operation-not-allowed': 'Google sign-in is switched off for this Firebase project.',
  'auth/configuration-not-found': 'Google sign-in is switched off for this Firebase project.',
  'auth/network-request-failed': 'Could not reach Google. Check your connection and try again.',
  PLAY_SERVICES_NOT_AVAILABLE: 'Google Play services needs to be installed or updated on this phone.',
  DEVELOPER_ERROR: 'This build is not registered for Google sign-in. Add its SHA-1 fingerprint in Firebase.',
  '10': 'This build is not registered for Google sign-in. Add its SHA-1 fingerprint in Firebase.',
};
