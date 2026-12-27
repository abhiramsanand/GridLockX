import { Text, type TextProps } from 'react-native';
import { color, font } from '../theme';

const variants = {
  display: { fontFamily: font.display, fontSize: 34, lineHeight: 42 },
  title: { fontFamily: font.title, fontSize: 21, lineHeight: 28 },
  label: { fontFamily: font.title, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: font.strong, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.body, fontSize: 13, lineHeight: 18 },
} as const;

export function Txt({ v = 'body', c = color.cream, style, ...rest }: TextProps & { v?: keyof typeof variants; c?: string }) {
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[variants[v], { color: c }, style]} />;
}
