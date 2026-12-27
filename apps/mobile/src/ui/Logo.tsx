import Svg, { G, Path, Rect } from 'react-native-svg';
import { color, team } from '../theme';

/** A pookalam split by a wall: two teams, one board. */
export function Logo({ size = 160 }: { size?: number }) {
  const petal = 'M0 -20 Q13 -34 0 -54 Q-13 -34 0 -20Z';
  const small = 'M0 -10 Q8 -19 0 -30 Q-8 -19 0 -10Z';
  const half = [22.5, 67.5, 112.5, 157.5];
  return (
    <Svg width={size} height={size} viewBox="-60 -60 120 120" accessibilityLabel="GridLockX">
      {half.map((a) => (
        <G key={a}>
          <Path d={petal} fill={team.ORANGE.main} transform={`rotate(${a})`} />
          <Path d={petal} fill={team.BLUE.main} transform={`rotate(${-a})`} />
          <Path d={small} fill={team.ORANGE.light} transform={`rotate(${a})`} />
          <Path d={small} fill={team.BLUE.light} transform={`rotate(${-a})`} />
        </G>
      ))}
      <Rect x={-3.500} y={-58} width={7} height={116} rx={3.500} fill={color.gold} stroke={color.night} strokeWidth={3} />
    </Svg>
  );
}
