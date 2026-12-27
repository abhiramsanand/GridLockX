import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (fn: () => Promise<void>) => {
  if (Platform.OS !== 'web') fn().catch(() => {}); // devices without a motor reject; nothing to do
};
export const haptic = {
  tick: () => run(() => Haptics.selectionAsync()),
  move: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  block: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  win: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
