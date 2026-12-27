import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, MAX_WIDTH } from '../theme';
import { Txt } from './Txt';

export function Screen({ title, children, footer }: { title?: string; children: ReactNode; footer?: ReactNode }) {
  const router = useRouter();
  return (
    <SafeAreaView style={s.root}>
      {title && (
        <View style={s.header}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} style={s.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          >
            <Txt v="title">‹</Txt>
          </Pressable>
          <Txt v="title" accessibilityRole="header">{title}</Txt>
        </View>
      )}
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      {footer && <View style={s.footer}>{footer}</View>}
    </SafeAreaView>
  );
}

/** The double gold line of a kasavu border. */
export const Kasavu = () => (
  <View style={{ gap: 3 }} accessible={false}>
    <View style={{ height: 3, backgroundColor: color.gold }} />
    <View style={{ height: 1, backgroundColor: color.gold }} />
  </View>
);

const inner = { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' } as const;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.night },
  header: { ...inner, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 44, height: 44, borderRadius: 12, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  body: { ...inner, flexGrow: 1, padding: 20, gap: 16 },
  footer: { ...inner, paddingHorizontal: 20, paddingBottom: 16, paddingTop: 8, gap: 10 },
});
