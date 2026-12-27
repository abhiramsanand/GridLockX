import {
  isGoal, rateLastAction, sameCell, type Block, type Cell, type Edge, type GameState, type LegalMove, type PlayerId, type PlayerState,
} from '@gridlockx/engine';
import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { color, team } from '../theme';
import { Txt } from '../ui/Txt';

/** Which way is out, per home edge. */
const OUT: Record<Edge, { x: number; y: number; deg: number }> = {
  NORTH: { x: 0, y: -1, deg: 0 }, EAST: { x: 1, y: 0, deg: 90 }, SOUTH: { x: 0, y: 1, deg: 180 }, WEST: { x: -1, y: 0, deg: 270 },
};

export interface BlockPreview {
  block: Block;
  valid: boolean;
}
interface Props {
  state: GameState;
  /** Outer width and height in pixels. */
  size: number;
  /** Whose destination, moves and pawn to emphasise. */
  focus: PlayerId | null;
  targets: LegalMove[];
  preview: BlockPreview | null;
  /** Position in cell units, so 0..12 on each axis. */
  onTouch: (x: number, y: number, phase: 'move' | 'end') => void;
}

export function Board({ state, size, focus, targets, preview, onTouch }: Props) {
  const n = state.config.size;
  const margin = Math.max(20, Math.round(size * 0.066));
  const cell = (size - margin * 2) / n;
  const place = (e: GestureResponderEvent, phase: 'move' | 'end') =>
    onTouch(e.nativeEvent.locationX / cell, e.nativeEvent.locationY / cell, phase);
  const last = state.lastEntry;
  const rated = rateLastAction(state) !== null;

  return (
    <View style={{ width: size, height: size }}>
      <Ground state={state} size={size} margin={margin} cell={cell} />
      {Object.values(state.players).map((p) => (
        <Home key={p.id} player={p} yours={p.id === focus} size={size} margin={margin} />
      ))}
      <View style={{ position: 'absolute', left: margin, top: margin, width: cell * n, height: cell * n }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {targets.map((t) => (
            <Target key={`${t.to.row}:${t.to.col}`} to={t.to} cell={cell} tint={focus ? team[state.players[focus].team].main : color.gold} />
          ))}
          {state.blocks.map((b) => (
            <Wall
              key={`${b.row}:${b.col}`} block={b} cell={cell} fill={team[b.team].main} edge={team[b.team].light}
              fresh={last?.type === 'PLACE_BLOCK' && last.block.row === b.row && last.block.col === b.col}
              rated={rated && last?.type === 'PLACE_BLOCK' && last.block.row === b.row && last.block.col === b.col}
            />
          ))}
          {Object.values(state.players).map((p) => (
            <Pawn key={p.id} player={p} cell={cell} margin={margin} span={cell * n} rated={rated && last?.type === 'MOVE' && last.playerId === p.id} active={state.status === 'ACTIVE' && state.currentPlayer === p.id} />
          ))}
          {preview && <Ghost preview={preview} cell={cell} />}
        </View>
        {/* Childless, so locationX/Y are always relative to the grid. */}
        <View
          testID="board-touch"
          accessibilityLabel="Game board"
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => place(e, 'move')}
          onResponderMove={(e) => place(e, 'move')}
          onResponderRelease={(e) => place(e, 'end')}
        />
      </View>
    </View>
  );
}

/** Everything that never changes during a match. */
const Ground = memo(function Ground({ state, size, margin, cell }: { state: GameState; size: number; margin: number; cell: number }) {
  const n = state.config.size;
  const { seats } = state.config;
  const span = cell * n;
  const gap = Math.max(1, cell * 0.06);
  const cells = useMemo(() => Array.from({ length: n * n }, (_, i) => ({ row: Math.floor(i / n), col: i % n })), [n]);
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Rect x={1} y={1} width={size - 2} height={size - 2} rx={margin * 0.9} fill={color.deep} stroke={color.gold} strokeWidth={1.5} />
      <G x={margin} y={margin}>
        {cells.map((c) => {
          const homes = seats.filter((s) => isGoal(c, s.goal, n));
          const start = seats.find((s) => sameCell(s.start, c));
          const w = cell - gap * 2;
          const mid = w / 2;
          return (
            <G key={`${c.row}:${c.col}`} x={c.col * cell + gap} y={c.row * cell + gap}>
              <Rect width={w} height={w} rx={cell * 0.16} fill={(c.row + c.col) % 2 ? '#213D35' : '#27483F'} />
              {homes.length === 1 && homes.map((h) => (
                <G key={h.id}>
                  <Rect width={w} height={w} rx={cell * 0.16} fill={team[h.team].main} opacity={0.3} />
                  {!start && (
                    <Path
                      d={`M${mid - w * 0.2} ${mid + w * 0.1} L${mid} ${mid - w * 0.12} L${mid + w * 0.2} ${mid + w * 0.1}`}
                      transform={`rotate(${OUT[h.goal].deg} ${mid} ${mid})`} stroke={team[h.team].light} strokeWidth={1.8}
                      strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.75}
                    />
                  )}
                </G>
              ))}
              {/* A corner is home for one player from each team, so it shows both colours. */}
              {homes.length === 2 && homes.map((h) => (
                <Path key={h.id} d={cornerHalf(c, h.goal, w)} fill={team[h.team].main} opacity={0.42} />
              ))}
              {start && (
                <Rect
                  x={w * 0.2} y={w * 0.2} width={w * 0.6} height={w * 0.6} rx={start.team === 'BLUE' ? w * 0.3 : w * 0.14}
                  fill="none" stroke={color.cream} strokeWidth={1.2} strokeDasharray="2.5 2.5" opacity={0.6}
                />
              )}
            </G>
          );
        })}
        <Centre x={span / 2} y={span / 2} r={cell * 0.9} />
      </G>
    </Svg>
  );
}, (a, b) => a.size === b.size && a.state.config === b.state.config);

/** A faint pookalam at the centre of the board. */
const Centre = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <G x={x} y={y} opacity={0.22}>
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <Path key={a} d={`M0 ${-r * 0.25} Q${r * 0.3} ${-r * 0.6} 0 ${-r} Q${-r * 0.3} ${-r * 0.6} 0 ${-r * 0.25}Z`} fill={color.gold} transform={`rotate(${a})`} />
    ))}
  </G>
);

function usePulse(from: number, to: number, ms: number) {
  const v = useSharedValue(from);
  useEffect(() => {
    v.set(withRepeat(withTiming(to, { duration: ms, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [v, to, ms]);
  return v;
}

/** The triangle of a corner cell that lies against `goal`. */
function cornerHalf(c: Cell, goal: Edge, w: number): string {
  const inner = `${c.col === 0 ? w : 0} ${c.row === 0 ? w : 0}`;
  const outer = `${c.col === 0 ? 0 : w} ${c.row === 0 ? 0 : w}`;
  const along = goal === 'NORTH' || goal === 'SOUTH'
    ? `${c.col === 0 ? w : 0} ${c.row === 0 ? 0 : w}`
    : `${c.col === 0 ? 0 : w} ${c.row === 0 ? w : 0}`;
  return `M${outer} L${along} L${inner}Z`;
}

/** The labelled gate outside a home edge. Its badge repeats the shape and number of the pawn it belongs to. */
function Home({ player, yours, size, margin }: { player: PlayerState; yours: boolean; size: number; margin: number }) {
  const { goal, finished } = player;
  const t = team[player.team];
  const lit = yours || finished;
  const pulse = usePulse(0.35, 1, 800);
  const glow = useAnimatedStyle(() => ({ opacity: yours && !finished ? pulse.get() : 0 }));
  const span = size - margin * 2;
  const thick = margin * 0.74;
  const side = goal === 'WEST' || goal === 'EAST';
  // Side labels read along their edge; the badge is turned back so its number stays upright.
  const turn = goal === 'WEST' ? -90 : goal === 'EAST' ? 90 : 0;
  const centre = { x: size / 2 + OUT[goal].x * (size / 2 - margin / 2), y: size / 2 + OUT[goal].y * (size / 2 - margin / 2) };
  const text = { fontSize: margin * 0.46, lineHeight: thick, letterSpacing: 1.5 };
  const ink = lit ? color.night : t.light;
  const d = thick * 0.82;
  const badge = { width: d, height: d, borderRadius: player.team === 'BLUE' ? d / 2 : d * 0.26 };
  return (
    <View
      pointerEvents="none" testID={`home-${player.id}`} accessible
      accessibilityLabel={`${yours ? 'Your home' : `Home of ${t.name} ${player.id[1]}`}, ${goal.toLowerCase()} edge${finished ? ', reached' : ''}`}
      style={{
        position: 'absolute', left: centre.x - span / 2, top: centre.y - thick / 2, width: span, height: thick, borderRadius: thick / 2,
        backgroundColor: lit ? t.main : t.dark, borderWidth: 1, borderColor: t.main, transform: [{ rotate: `${turn}deg` }],
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: margin * 0.4,
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: thick / 2, boxShadow: `0 0 12px 2px ${t.main}` }, glow]} />
      <Txt v="label" c={ink} allowFontScaling={false} style={[text, { flex: 1, textAlign: 'right' }]}>{finished ? 'SAFE' : yours ? 'YOUR' : t.name.toUpperCase()}</Txt>
      <View style={[badge, { backgroundColor: t.main, borderWidth: 1.5, borderColor: color.cream, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${side ? -turn : 0}deg` }] }]}>
        <Txt v="label" c={color.night} allowFontScaling={false} style={{ fontSize: d * 0.62, lineHeight: d * 0.9 }}>{player.id[1]}</Txt>
      </View>
      <Txt v="label" c={ink} allowFontScaling={false} style={[text, { flex: 1 }]}>HOME</Txt>
    </View>
  );
}

function Target({ to, cell, tint }: { to: Cell; cell: number; tint: string }) {
  const pulse = usePulse(0.8, 1, 600);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const d = cell * 0.74;
  return (
    <Animated.View style={[{
      position: 'absolute', left: to.col * cell + (cell - d) / 2, top: to.row * cell + (cell - d) / 2, width: d, height: d,
      borderRadius: d * 0.3, borderWidth: 2, borderColor: tint, backgroundColor: `${tint}55`,
    }, style]} />
  );
}

function wallBox({ row, col, orientation }: Block, cell: number) {
  const thick = Math.max(5, cell * 0.24);
  const inset = cell * 0.05;
  const long = cell * 2 - inset * 2;
  return orientation === 'HORIZONTAL'
    ? { left: col * cell + inset, top: (row + 1) * cell - thick / 2, width: long, height: thick }
    : { left: (col + 1) * cell - thick / 2, top: row * cell + inset, width: thick, height: long };
}

const Wall = memo(function Wall({ block, cell, fill, edge, fresh, rated }: {
  block: Block; cell: number; fill: string; edge: string; fresh: boolean; rated: boolean;
}) {
  const drop = useSharedValue(0);
  useEffect(() => {
    drop.set(withSpring(1, { damping: 13, stiffness: 190 }));
  }, [drop]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, drop.get() * 2), transform: [{ scale: 1.5 - 0.5 * drop.get() }] }));
  return (
    <Animated.View style={[{
      position: 'absolute', ...wallBox(block, cell), backgroundColor: fill, borderRadius: 3,
      borderWidth: rated ? 2 : 1, borderColor: rated ? color.gold : edge,
      boxShadow: rated ? `0 0 16px 3px ${color.gold}` : fresh ? `0 0 10px ${edge}` : '0 2px 3px rgba(0,0,0,0.5)',
    }, style]} />
  );
});

function Ghost({ preview, cell }: { preview: BlockPreview; cell: number }) {
  const tint = preview.valid ? color.good : color.bad;
  return (
    <View
      testID={preview.valid ? 'preview-valid' : 'preview-invalid'}
      style={{ position: 'absolute', ...wallBox(preview.block, cell), backgroundColor: tint, borderRadius: 3, borderWidth: 1, borderColor: color.cream, boxShadow: `0 0 12px ${tint}` }}
    />
  );
}

const Pawn = memo(function Pawn({ player, cell, margin, span, active, rated }: {
  player: PlayerState; cell: number; margin: number; span: number; active: boolean; rated: boolean;
}) {
  const { row, col } = player.position;
  // A finished pawn leaves the grid and rests on its home gate, so it never looks like an obstacle.
  const out = OUT[player.goal];
  const reach = span / 2 + margin / 2;
  const left = player.finished ? span / 2 + out.x * reach - cell / 2 : col * cell;
  const top = player.finished ? span / 2 + out.y * reach - cell / 2 : row * cell;
  const x = useSharedValue(left);
  const y = useSharedValue(top);
  const lift = useSharedValue(1);
  useEffect(() => {
    const ease = { duration: player.finished ? 650 : 280, easing: Easing.out(Easing.cubic) };
    x.set(withTiming(left, ease));
    y.set(withTiming(top, ease));
    lift.set(withSequence(withTiming(1.25, { duration: 130 }), withTiming(1, { duration: 170 })));
  }, [left, top, player.finished, x, y, lift]);
  const ring = usePulse(0.9, 1.25, 700);
  const body = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: lift.get() }] }));
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: ring.get() }] }));
  const t = team[player.team];
  const d = cell * 0.8;
  // Blue is round and Orange is squared, so teams differ by shape as well as colour.
  const radius = player.team === 'BLUE' ? d / 2 : d * 0.26;
  return (
    <Animated.View style={[{ position: 'absolute', width: cell, height: cell, alignItems: 'center', justifyContent: 'center', zIndex: active ? 2 : 1 }, body]}>
      {active && !player.finished && (
        <Animated.View style={[{ position: 'absolute', width: d, height: d, borderRadius: radius, borderWidth: 2, borderColor: color.gold }, halo]} />
      )}
      <View style={{
        width: d, height: d, borderRadius: radius, backgroundColor: t.main, borderWidth: 2, borderColor: color.cream,
        alignItems: 'center', justifyContent: 'center',
        boxShadow: rated ? `0 0 14px 4px ${color.gold}` : '0 3px 5px rgba(0,0,0,0.55)',
      }}>
        <Txt v="label" c={color.night} allowFontScaling={false} style={{ fontSize: d * 0.55, lineHeight: d * 0.8 }}>
          {player.finished ? '✓' : player.id[1]}
        </Txt>
      </View>
    </Animated.View>
  );
});
