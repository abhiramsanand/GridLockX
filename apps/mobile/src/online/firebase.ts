import AsyncStorage from '@react-native-async-storage/async-storage';
import { REGION, type Api, type LobbyErrorCode, type Reply } from '@gridlockx/protocol';
import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, getReactNativePersistence, initializeAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { Platform } from 'react-native';
import type { PlayError } from '../match/session';

const useEmulators = process.env.EXPO_PUBLIC_USE_EMULATORS === '1';
const env = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
};
const DEMO = 'demo-gridlockx';

/** False when this build has no Firebase project; online screens then say so. */
export const onlineConfigured = useEmulators || Object.values(env).every(Boolean);

interface Services {
  auth: Auth;
  db: Firestore;
  rtdb: Database;
  functions: Functions;
}
let services: Services | null = null;

/** Lazily connects, so offline play never touches Firebase. */
export function firebase(): Services {
  if (services) return services;
  if (!onlineConfigured) throw new Error('Firebase is not configured');
  const host = process.env.EXPO_PUBLIC_EMULATOR_HOST || (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1');
  const app = getApps()[0] ?? initializeApp(
    useEmulators ? { apiKey: 'demo', projectId: DEMO, authDomain: `${DEMO}.firebaseapp.com`, databaseURL: `http://${host}:9000?ns=${DEMO}-default-rtdb` } : { ...(env as Record<string, string>), authDomain: `${env.projectId}.firebaseapp.com` },
  );
  const auth = Platform.OS === 'web'
    ? getAuth(app)
    : initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  services = { auth, db: getFirestore(app), rtdb: getDatabase(app), functions: getFunctions(app, REGION) };
  if (useEmulators) {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(services.db, host, 8080);
    connectDatabaseEmulator(services.rtdb, host, 9000);
    connectFunctionsEmulator(services.functions, host, 5001);
  }
  return services;
}

type ApiReply<T> = Reply<T> | { ok: false; error: PlayError | { code: LobbyErrorCode; message: string } };
const TRANSIENT = new Set(['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal', 'functions/unknown', 'functions/aborted']);

const SIGNED_OUT = { ok: false, error: { code: 'SIGNED_OUT', message: 'Sign in with Google to play online.' } } as const;

/**
 * Calls a function, retrying lost connections. That is safe because every function is
 * idempotent; submitAction in particular recognises a repeated actionId.
 */
export async function call<K extends keyof Api>(name: K, data: Api[K][0]): Promise<ApiReply<Api[K][1]>> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { auth } = firebase();
      await auth.authStateReady();
      if (!auth.currentUser) return SIGNED_OUT;
      const { data: reply } = await httpsCallable(firebase().functions, name, { timeout: 10_000 })(data);
      return reply as Reply<Api[K][1]>;
    } catch (e) {
      const { code, message } = e as { code?: string; message?: string };
      if (attempt < 3 && (!code || TRANSIENT.has(code))) {
        await new Promise((r) => setTimeout(r, attempt * 800));
        continue;
      }
      if (code === 'functions/unauthenticated' || code === 'functions/permission-denied') return SIGNED_OUT;
      if (code === 'functions/invalid-argument') {
        return { ok: false, error: { code: 'MALFORMED_ACTION', message: message ?? 'That is not valid.' } };
      }
      console.warn(`${name} failed`, e);
      return { ok: false, error: { code: 'OFFLINE', message: 'Could not reach the game server. Check your connection and try again.' } };
    }
  }
}
