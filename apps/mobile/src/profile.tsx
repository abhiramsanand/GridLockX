import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Profile } from '@gridlockx/protocol';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const KEY = 'profile.v1';
const ROOM_KEY = 'lastRoom.v1';
export const DEFAULT_NAME = 'Player';
const fallback: Profile = { name: DEFAULT_NAME, avatar: 'boat' };

interface Value {
  profile: Profile;
  saveProfile: (p: Profile) => void;
  /** The room to return to after a restart or disconnection. */
  lastRoom: string | null;
  setLastRoom: (code: string | null) => void;
}
const Ctx = createContext<Value | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState(fallback);
  const [lastRoom, setRoom] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(ROOM_KEY)])
      .then(([p, r]) => {
        if (p) setProfile({ ...fallback, ...JSON.parse(p) });
        setRoom(r);
      })
      .catch((e) => console.warn('Could not read the saved profile', e))
      .finally(() => setLoaded(true));
  }, []);

  const value = useMemo<Value>(() => ({
    profile,
    saveProfile: (p) => {
      setProfile(p);
      AsyncStorage.setItem(KEY, JSON.stringify(p)).catch((e) => console.warn('Could not save the profile', e));
    },
    lastRoom,
    setLastRoom: (code) => {
      setRoom(code);
      (code ? AsyncStorage.setItem(ROOM_KEY, code) : AsyncStorage.removeItem(ROOM_KEY)).catch(() => {});
    },
  }), [profile, lastRoom]);
  return loaded ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : null;
}

export function useProfile(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProfile needs ProfileProvider');
  return v;
}
