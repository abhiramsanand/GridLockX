import type { TeamId } from '@gridlockx/engine';

/** Night over the backwaters, edged with kasavu gold. */
export const color = {
  night: '#0A1311',
  deep: '#0F1C19',
  surface: '#152622',
  raised: '#1D332D',
  line: '#2A463E',
  cream: '#F5ECD7',
  muted: '#9DB3A9',
  gold: '#DDB65C',
  goldDeep: '#8C6E2E',
  good: '#4FD18B',
  bad: '#FF5C5C',
} as const;

export const team: Record<TeamId, { name: string; main: string; light: string; dark: string; wash: string }> = {
  BLUE: { name: 'Blue', main: '#3D8BFF', light: '#A5CBFF', dark: '#133A78', wash: 'rgba(61,139,255,0.14)' },
  ORANGE: { name: 'Orange', main: '#FF7F32', light: '#FFC7A0', dark: '#7A3410', wash: 'rgba(255,127,50,0.14)' },
};

export const font = {
  display: 'BalooChettan2_800ExtraBold',
  title: 'BalooChettan2_700Bold',
  body: 'Manjari_400Regular',
  strong: 'Manjari_700Bold',
} as const;

export const MAX_WIDTH = 520;
