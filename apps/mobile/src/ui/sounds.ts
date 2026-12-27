import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';

const files = {
  move: require('../../assets/sounds/move.wav'),
  jump: require('../../assets/sounds/jump.wav'),
  block: require('../../assets/sounds/block.wav'),
  error: require('../../assets/sounds/error.wav'),
  turn: require('../../assets/sounds/turn.wav'),
  home: require('../../assets/sounds/home.wav'),
  magnifico: require('../../assets/sounds/magnifico.wav'),
  incrediblo: require('../../assets/sounds/incrediblo.wav'),
  win: require('../../assets/sounds/win.wav'),
} as const;
export type Sound = keyof typeof files;

const KEY = 'sound.v1';
const players = new Map<Sound, AudioPlayer>();
const listeners = new Set<() => void>();
let enabled = true;

const setEnabled = (on: boolean) => {
  enabled = on;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem(KEY).then((v) => v === 'off' && setEnabled(false)).catch(() => {});

/** Loads everything up front so the first effect is not late, and lets the player's own music carry on. */
export function prepareSounds(): void {
  if (players.size > 0) return;
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  for (const name of Object.keys(files) as Sound[]) players.set(name, createAudioPlayer(files[name]));
}

/** Sound is decoration: if it cannot play, the game carries on. */
export function playSound(name: Sound): void {
  if (!enabled) return;
  prepareSounds();
  const player = players.get(name)!;
  Promise.resolve(player.seekTo(0)).then(() => player.play()).catch(() => {});
}

export function useSoundSetting(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => enabled, () => enabled);
  return [on, (next) => {
    setEnabled(next);
    AsyncStorage.setItem(KEY, next ? 'on' : 'off').catch(() => {});
    if (next) playSound('turn');
    else players.forEach((p) => p.pause());
  }];
}
