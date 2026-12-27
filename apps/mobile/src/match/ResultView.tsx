import { PLAYER_IDS, teamOf, TEAM_IDS, type PlayerId } from '@gridlockx/engine';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import { color, team as teams } from '../theme';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Kasavu, Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';
import type { MatchSession } from './session';

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function ResultView({ session, onExit }: { session: MatchSession; onExit: () => void }) {
  const { state, seats } = session;
  const order = [...TEAM_IDS].sort((a, b) => Number(b === state.winner) - Number(a === state.winner));
  const winners = state.winner ? PLAYER_IDS.filter((p) => teamOf(p) === state.winner) : [];
  const moves = PLAYER_IDS.reduce((sum, p) => sum + state.players[p].stats.moves, 0);
  const tint = state.winner ? teams[state.winner] : null;
  return (
    <View style={{ flex: 1 }}>
      <Screen footer={<>
        <Button label="Rematch" kind="primary" onPress={session.rematch} />
        <Button label="Return to home" onPress={onExit} />
      </>}>
        <Animated.View entering={ZoomIn.duration(350)} style={{ alignItems: 'center', gap: 6, paddingTop: 12 }}>
          <Txt v="display" c={tint?.light ?? color.cream} testID="result">
            {tint ? `Team ${tint.name} wins` : 'Match abandoned'}
          </Txt>
          {tint ? (
            <View style={{ flexDirection: 'row', gap: 28, paddingTop: 8 }}>
              {winners.map((p) => (
                <View key={p} style={{ alignItems: 'center', gap: 4 }}>
                  <Avatar id={seats[p].avatar} size={76} ring={tint.main} />
                  <Txt v="label">{seats[p].name}</Txt>
                </View>
              ))}
            </View>
          ) : <Txt c={color.muted}>Everyone was away for too long.</Txt>}
        </Animated.View>
        <Kasavu />
        <View style={s.summary}>
          <Fact label="Duration" value={clock((session.endedAt ?? Date.now()) - session.startedAt)} />
          <Fact label="Moves" value={String(moves)} />
          <Fact label="Blocks" value={String(state.blocks.length)} />
        </View>
        {order.map((id, i) => (
          <Animated.View key={id} entering={FadeInUp.delay(150 + i * 120)} style={[s.team, { borderColor: teams[id].main }]}>
            <View style={s.line}>
              <Txt v="label" c={teams[id].light} style={{ flex: 1 }}>Team {teams[id].name}</Txt>
              <Txt v="strong" c={color.muted}>
                {state.config.blocksPerTeam - state.blocksRemaining[id]} of {state.config.blocksPerTeam} blocks used
              </Txt>
            </View>
            {PLAYER_IDS.filter((p) => teamOf(p) === id).map((p) => <Row key={p} id={p} session={session} />)}
          </Animated.View>
        ))}
      </Screen>
      {tint && <Petals colors={[tint.main, tint.light, color.gold]} />}
    </View>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <View style={{ alignItems: 'center', flex: 1 }}>
    <Txt v="title">{value}</Txt>
    <Txt v="small" c={color.muted}>{label}</Txt>
  </View>
);

function Row({ id, session: { state, seats } }: { id: PlayerId; session: MatchSession }) {
  const { stats, finished } = state.players[id];
  const facts = [`${stats.moves} moves`, `${stats.jumps} jumps`, `${stats.blocksPlaced} blocks`];
  if (stats.timeouts > 0) facts.push(`${stats.timeouts} timed out`);
  return (
    <View style={s.line}>
      <Avatar id={seats[id].avatar} size={34} ring={teams[teamOf(id)].main} />
      <View style={{ flex: 1 }}>
        <Txt v="strong" numberOfLines={1}>{seats[id].name}</Txt>
        <Txt v="small" c={color.muted}>{facts.join(', ')}</Txt>
      </View>
      <Txt v="small" c={finished ? color.good : color.muted}>{finished ? 'Reached home' : 'On the way'}</Txt>
    </View>
  );
}

/** Flower petals, as if a pookalam had been thrown in the air. */
function Petals({ colors }: { colors: string[] }) {
  const { width, height } = useWindowDimensions();
  const petals = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    x: Math.random() * width, delay: Math.random() * 900, spin: 200 + Math.random() * 500, size: 8 + Math.random() * 9, tint: colors[i % colors.length]!,
  // One burst per result; later prop changes must not restart it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {petals.map((p, i) => <Petal key={i} {...p} drop={height + 40} />)}
    </View>
  );
}
function Petal({ x, delay, spin, size, tint, drop }: { x: number; delay: number; spin: number; size: number; tint: string; drop: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration: 2800, easing: Easing.in(Easing.quad) })));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.get() * 0.5,
    transform: [{ translateY: -30 + t.get() * drop }, { translateX: Math.sin(t.get() * 9) * 24 }, { rotate: `${t.get() * spin}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: x, width: size, height: size * 1.5, borderTopLeftRadius: size, borderBottomRightRadius: size, backgroundColor: tint }, style]} />;
}

const s = StyleSheet.create({
  summary: { flexDirection: 'row' },
  team: { backgroundColor: color.surface, borderRadius: 14, borderLeftWidth: 4, padding: 14, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
