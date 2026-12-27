import type { Rating } from '@gridlockx/engine';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { color, font } from '../theme';
import { Txt } from '../ui/Txt';

/** How long each award stays up. Offline bots wait this long before playing on. */
export const ACCOLADE_MS: Record<Rating, number> = { MAGNIFICO: 1500, INCREDIBLO: 2600 };

interface Props {
  rating: Rating;
  name: string;
  tint: string;
  light: string;
  size: number;
}

/** Drawn over the board and never touchable, so it cannot hold up play. */
export function Accolade({ rating, name, tint, light, size }: Props) {
  const grand = rating === 'INCREDIBLO';
  const show = useSharedValue(0);
  const pop = useSharedValue(0);
  const bloom = useSharedValue(0);
  useEffect(() => {
    const total = ACCOLADE_MS[rating];
    show.set(withSequence(withTiming(1, { duration: 120 }), withDelay(total - 420, withTiming(0, { duration: 300 }))));
    pop.set(withSpring(1, { damping: grand ? 8 : 12, stiffness: 170 }));
    bloom.set(withTiming(1, { duration: total, easing: Easing.out(Easing.cubic) }));
  }, [bloom, grand, pop, rating, show]);

  const veil = useAnimatedStyle(() => ({ opacity: show.get() }));
  const words = useAnimatedStyle(() => ({ transform: [{ scale: 0.3 + 0.7 * pop.get() }, { rotate: `${(1 - pop.get()) * -8}deg` }] }));
  const flower = useAnimatedStyle(() => ({
    opacity: 1 - bloom.get() * 0.35,
    transform: [{ scale: 0.2 + bloom.get() * 0.85 }, { rotate: `${bloom.get() * (grand ? 120 : 45)}deg` }],
  }));
  const label = Math.min(size * (grand ? 0.125 : 0.1), 58);

  return (
    <Animated.View pointerEvents="none" testID={`accolade-${rating}`} accessibilityLiveRegion="assertive" accessibilityLabel={`${rating}! ${name}`}
      style={[StyleSheet.absoluteFill, s.centre, { backgroundColor: grand ? 'rgba(6,10,9,0.72)' : 'rgba(6,10,9,0.35)' }, veil]}>
      <Animated.View style={[s.flower, flower]}>
        <Pookalam size={size * (grand ? 1.05 : 0.72)} rings={grand ? [tint, color.gold, light] : [color.gold, color.goldDeep]} />
      </Animated.View>
      {Array.from({ length: grand ? 20 : 8 }, (_, i) => (
        <Spark key={i} angle={(i / (grand ? 20 : 8)) * Math.PI * 2} reach={size * (grand ? 0.55 : 0.38)} progress={bloom} tint={i % 2 ? color.gold : light} />
      ))}
      <Animated.View style={[s.banner, { borderColor: color.gold, backgroundColor: grand ? color.gold : color.night }, words]}>
        <View style={[s.kasavu, { backgroundColor: grand ? color.night : color.gold }]} />
        <Txt allowFontScaling={false} numberOfLines={1} c={grand ? color.night : color.gold}
          style={{ fontFamily: font.display, fontSize: label, lineHeight: label * 1.3, letterSpacing: 1 }}>
          {rating}!
        </Txt>
        <Txt v="strong" c={grand ? color.night : color.cream}>{name}</Txt>
        <View style={[s.kasavu, { backgroundColor: grand ? color.night : color.gold }]} />
      </Animated.View>
    </Animated.View>
  );
}

const Pookalam = ({ size, rings }: { size: number; rings: string[] }) => (
  <Svg width={size} height={size} viewBox="-100 -100 200 200">
    {rings.map((fill, ring) => {
      const outer = 98 - ring * 27;
      const inner = outer * 0.3;
      return (
        <G key={fill} opacity={0.9}>
          {Array.from({ length: 12 }, (_, i) => (
            <Path key={i} fill={fill} transform={`rotate(${i * 30 + ring * 15})`}
              d={`M0 ${-inner} Q${outer * 0.24} ${-outer * 0.65} 0 ${-outer} Q${-outer * 0.24} ${-outer * 0.65} 0 ${-inner}Z`} />
          ))}
        </G>
      );
    })}
  </Svg>
);

function Spark({ angle, reach, progress, tint }: { angle: number; reach: number; progress: SharedValue<number>; tint: string }) {
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: 1 - p,
      transform: [{ translateX: Math.cos(angle) * reach * p }, { translateY: Math.sin(angle) * reach * p }, { rotate: `${angle + p * 6}rad` }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', width: 9, height: 15, borderTopLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: tint }, style]} />;
}

const s = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  flower: { position: 'absolute' },
  banner: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 14, borderWidth: 2, maxWidth: '96%', boxShadow: '0 6px 24px rgba(0,0,0,0.6)' },
  kasavu: { height: 2, alignSelf: 'stretch', borderRadius: 1 },
});
