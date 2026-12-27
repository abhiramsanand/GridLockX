import type { AvatarId } from '@gridlockx/protocol';
import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { color } from '../theme';

const g = color.gold;
const c = color.cream;

/** Everyday Kerala, drawn small: snake boat, brass lamp, coconut palm, festival parasol, lotus and chenda. */
const art: Record<AvatarId, ReactNode> = {
  boat: (
    <G>
      <Path d="M6 24 Q20 34 32 27 Q35 24 35 13 Q31 22 24 24 Q15 26 6 24Z" fill={g} />
      <Path d="M13 24 V15 M19 25 V15 M25 23 V14" stroke={c} strokeWidth={2} strokeLinecap="round" />
      <Path d="M7 34 Q12 31 17 34 T27 34 T35 33" stroke={c} strokeWidth={1.5} fill="none" opacity={0.5} />
    </G>
  ),
  lamp: (
    <G>
      <Path d="M20 5 Q25 11 20 15 Q15 11 20 5Z" fill={c} />
      <Path d="M9 16 H31 Q28 22 20 22 Q12 22 9 16Z" fill={g} />
      <Rect x={18.5} y={21} width={3} height={10} fill={g} />
      <Path d="M11 35 Q13 30 20 30 Q27 30 29 35Z" fill={g} />
    </G>
  ),
  palm: (
    <G>
      <Path d="M20 15 Q23 25 19 36" stroke={g} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M20 15 Q10 8 5 18 Q12 13 20 15 Q12 17 11 26 Q15 18 20 15 Q30 8 35 18 Q28 13 20 15 Q28 17 29 26 Q25 18 20 15 Q19 7 25 4 Q22 9 20 15Z" fill={c} />
    </G>
  ),
  parasol: (
    <G>
      <Path d="M5 19 Q7 6 20 6 Q33 6 35 19 Q30 15.500 25 19 Q20 15.500 15 19 Q10 15.500 5 19Z" fill={g} />
      <Path d="M7 20 V24 M15 20 V25 M25 20 V25 M33 20 V24" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M20 18 V35" stroke={c} strokeWidth={2.2} strokeLinecap="round" />
    </G>
  ),
  lotus: (
    <G>
      <Path d="M20 8 Q27 17 20 29 Q13 17 20 8Z" fill={c} />
      <Path d="M10 13 Q19 17 19 29 Q9 26 10 13Z M30 13 Q21 17 21 29 Q31 26 30 13Z" fill={g} />
      <Path d="M4 21 Q14 20 19 30 Q8 32 4 21Z M36 21 Q26 20 21 30 Q32 32 36 21Z" fill={c} opacity={0.75} />
    </G>
  ),
  drum: (
    <G>
      <Rect x={10} y={12} width={20} height={19} fill={g} />
      <Path d="M10 13 L15 31 L20 13 L25 31 L30 13" stroke={color.goldDeep} strokeWidth={1.6} fill="none" />
      <Ellipse cx={20} cy={31} rx={10} ry={3.5} fill={g} />
      <Ellipse cx={20} cy={12} rx={10} ry={3.8} fill={c} />
      <Path d="M27 4 L22 11" stroke={c} strokeWidth={2} strokeLinecap="round" />
    </G>
  ),
};

export function Avatar({ id, size = 40, ring = color.line }: { id: AvatarId; size?: number; ring?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={18.8} fill={color.deep} stroke={ring} strokeWidth={2.4} />
      <G transform="translate(6 6) scale(0.7)">{art[id]}</G>
    </Svg>
  );
}
