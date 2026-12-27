import type { UserDoc } from '@gridlockx/protocol';
import { goOffline, goOnline, onDisconnect, onValue, push, ref, remove, serverTimestamp, set } from 'firebase/database';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAccount } from './auth';
import { firebase } from './firebase';

export type Live<T> = { status: 'LOADING' } | { status: 'GONE' } | { status: 'READY'; data: T };

/** Follows one document. GONE covers both missing and no longer permitted. */
export function useLiveDoc<T>(path: string | null): Live<T> {
  const uid = useUid();
  const [live, setLive] = useState<Live<T>>({ status: 'LOADING' });
  useEffect(() => {
    setLive({ status: 'LOADING' });
    if (!path || !uid) return;
    return onSnapshot(doc(firebase().db, path), (snap) => {
      // An empty cache is not proof of absence; wait for the server to say so.
      if (snap.exists()) setLive({ status: 'READY', data: snap.data() as T });
      else if (!snap.metadata.fromCache) setLive({ status: 'GONE' });
    }, (e) => {
      if (e.code !== 'permission-denied') console.warn(`Lost ${path}`, e);
      setLive({ status: 'GONE' });
    });
  }, [path, uid]);
  return live;
}

/** The signed-in player, or null. */
export function useUid(): string | null {
  const account = useAccount();
  return account.status === 'IN' ? account.uid : null;
}

export const useMyStats = (): UserDoc['stats'] | null => {
  const uid = useUid();
  const live = useLiveDoc<UserDoc>(uid && `users/${uid}`);
  return live.status === 'READY' ? live.data.stats : null;
};

/**
 * Publishes this device's presence while mounted and reports the connection.
 * `offset` converts the server clock to this device's: device time = server time - offset.
 */
export function useConnection(uid: string | null): { connected: boolean; offset: number } {
  const [connected, setConnected] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (!uid) return;
    const { rtdb } = firebase();
    goOnline(rtdb);
    const mine = push(ref(rtdb, `presence/${uid}/connections`));
    const lastSeen = ref(rtdb, `presence/${uid}/lastSeen`);
    const publish = async () => {
      // Register the clean-up first, so a drop in between cannot leave a ghost.
      await onDisconnect(mine).remove();
      await onDisconnect(lastSeen).set(serverTimestamp());
      await set(mine, true);
    };
    const stops = [
      onValue(ref(rtdb, '.info/connected'), (s) => {
        setConnected(s.val() === true);
        if (s.val() === true) publish().catch((e) => console.warn('Could not publish presence', e));
      }),
      onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => setOffset(Number(s.val()) || 0)),
    ];
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'background') goOffline(rtdb);
      if (next === 'active') goOnline(rtdb);
    });
    return () => {
      stops.forEach((stop) => stop());
      app.remove();
      remove(mine).catch(() => {}); // onDisconnect removes it if this cannot
    };
  }, [uid]);
  return { connected, offset };
}

export function usePresence(uids: string[]): Record<string, boolean> {
  const [online, setOnline] = useState<Record<string, boolean>>({});
  const key = [...uids].sort().join();
  useEffect(() => {
    if (!key) return;
    const stops = key.split(',').map((uid) =>
      onValue(ref(firebase().rtdb, `presence/${uid}/connections`), (s) => setOnline((o) => ({ ...o, [uid]: s.exists() })),
        (e) => console.warn('Cannot read presence', e)));
    return () => stops.forEach((stop) => stop());
  }, [key]);
  return online;
}
