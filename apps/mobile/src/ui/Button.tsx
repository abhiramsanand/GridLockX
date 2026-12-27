import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { color } from '../theme';
import { Txt } from './Txt';

interface Props {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet';
  tint?: string;
  icon?: ReactNode;
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
}

export function Button({ label, onPress, kind = 'secondary', tint = color.gold, icon, disabled, busy, style }: Props) {
  const off = disabled || busy;
  const ink = kind === 'primary' ? color.night : kind === 'quiet' ? color.muted : color.cream;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        s.base,
        kind === 'primary' && { backgroundColor: tint, borderBottomColor: 'rgba(0,0,0,0.35)', borderBottomWidth: 4 },
        kind === 'secondary' && s.secondary,
        pressed && { transform: [{ translateY: 2 }], opacity: 0.9 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : (
        <View style={s.row}>
          {icon}
          <Txt v="label" c={ink} numberOfLines={1}>{label}</Txt>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { minHeight: 52, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: color.raised, borderWidth: 1, borderColor: color.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
