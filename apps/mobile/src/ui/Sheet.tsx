import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { color, MAX_WIDTH } from '../theme';
import { Txt } from './Txt';

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={s.sheet}>
          <Txt v="title">{title}</Txt>
          {children}
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(4,8,7,0.7)' },
  sheet: {
    backgroundColor: color.surface, padding: 24, paddingBottom: 36, gap: 14, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center',
    borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 3, borderColor: color.gold,
  },
});
