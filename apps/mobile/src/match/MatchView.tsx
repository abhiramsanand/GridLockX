import {
  legalMoves, rateLastAction, teamOf, TEAM_IDS, validateBlock, type Block, type HistoryEntry, type Orientation, type PlayerId, type Rating,
} from '@gridlockx/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, MAX_WIDTH, team as teams } from '../theme';
import { Button } from '../ui/Button';
import { haptic } from '../ui/haptics';
import { Sheet } from '../ui/Sheet';
import { Txt } from '../ui/Txt';
import { playSound, prepareSounds, useSoundSetting } from '../ui/sounds';
import { Accolade, ACCOLADE_MS } from './Accolade';
import { Board } from './Board';
import { ResultView } from './ResultView';
import type { Choice, MatchSession, PlayError } from './session';
import { TeamPanel } from './TeamPanel';

type Mode = 'MOVE' | 'BLOCK';
interface Toast {
  id: number;
  text: string;
  bad: boolean;
}
const EDGE = { NORTH: 'top', SOUTH: 'bottom', EAST: 'right', WEST: 'left' } as const;
const RESULT_DELAY_MS = 1100;

export function MatchView({ session, onExit, leaveNote, onMenu }: {
  session: MatchSession;
  onExit: () => void;
  leaveNote: string;
  /** Told when the menu opens, so offline bots can wait. */
  onMenu?: (open: boolean) => void;
}) {
  const { state, seats, acting } = session;
  const [mode, setMode] = useState<Mode>('MOVE');
  const [orientation, setOrientation] = useState<Orientation>('HORIZONTAL');
  const [anchor, setAnchor] = useState<{ row: number; col: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [menu, setMenuState] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [award, setAward] = useState<{ version: number; rating: Rating; by: PlayerId } | null>(null);
  const [soundOn, setSoundOn] = useSoundSetting();
  const setMenu = (open: boolean) => {
    setMenuState(open);
    onMenu?.(open);
  };

  const me = acting && state.players[acting];
  const viewer = acting ?? session.self;
  const stock = viewer ? state.blocksRemaining[teamOf(viewer)] : 0;
  const effective: Mode = me?.finished ? 'BLOCK' : stock === 0 ? 'MOVE' : mode;
  const canPlay = !!acting && !sending && session.connected;
  const targets = useMemo(
    () => (acting && effective === 'MOVE' && canPlay ? legalMoves(state, acting) : []),
    [acting, canPlay, effective, state],
  );
  const block: Block | null = acting && effective === 'BLOCK' && anchor ? { ...anchor, orientation } : null;
  const blockError = useMemo(
    () => (anchor && acting && effective === 'BLOCK' ? validateBlock(state, { ...anchor, orientation }) : null),
    [acting, anchor, effective, orientation, state],
  );

  const say = (text: string, bad = false) => setToast({ id: Date.now(), text, bad });
  const explain = (e: PlayError) => {
    if (e.code !== 'BLOCK_SEALS_PATH' || !e.players) return e.message;
    return `That would leave ${e.players.map((p) => seats[p].name).join(' and ')} with no route.`;
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // React to every accepted action, whoever made it. Derived from state, so it cannot affect it.
  const seen = useRef(state.version);
  useEffect(() => {
    if (state.version === seen.current) return;
    seen.current = state.version;
    setMode('MOVE');
    setAnchor(null);
    const e = state.lastEntry;
    if (!e) return;
    const rating = rateLastAction(state);
    setAward(rating && { version: state.version, rating, by: e.playerId });
    if (rating === 'INCREDIBLO') haptic.win();
    else if (rating || e.type === 'PLACE_BLOCK') haptic.block();
    else haptic.move();
    // One sound per action: the most important thing that happened.
    if (state.status !== 'COMPLETED') {
      if (rating) playSound(rating === 'INCREDIBLO' ? 'incrediblo' : 'magnifico');
      else if (e.type === 'MOVE') playSound(e.finished ? 'home' : e.jump ? 'jump' : 'move');
      else if (e.type === 'PLACE_BLOCK') playSound('block');
    }
    const news = describe(e, (p) => seats[p].name);
    if (news) say(news);
  }, [state, seats]);

  useEffect(prepareSounds, []);
  useEffect(() => {
    if (!award) return;
    const t = setTimeout(() => setAward(null), ACCOLADE_MS[award.rating]);
    return () => clearTimeout(t);
  }, [award]);

  // A soft bell when it becomes this device's turn, once the last action's sound has passed.
  useEffect(() => {
    if (!acting || state.version === 0) return;
    const rating = rateLastAction(state);
    const t = setTimeout(() => playSound('turn'), rating ? ACCOLADE_MS[rating] : 450);
    return () => clearTimeout(t);
    // Only a new turn should ring; `state` changes exactly when its version does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acting, state.version]);

  const over = state.status !== 'ACTIVE';
  useEffect(() => {
    if (!over) {
      setShowResult(false);
      return;
    }
    if (state.status === 'COMPLETED') {
      haptic.win();
      playSound('win');
    }
    const t = setTimeout(() => setShowResult(true), RESULT_DELAY_MS);
    return () => clearTimeout(t);
  }, [over, state.status]);

  const onBack = useRef(() => {});
  useEffect(() => {
    onBack.current = () => (over ? onExit() : setMenu(true));
  });
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const send = async (choice: Choice) => {
    setSending(true);
    const error = await session.play(choice);
    setSending(false);
    if (error) {
      haptic.error();
      playSound('error');
      say(explain(error), true);
    }
  };

  const onTouch = (x: number, y: number, phase: 'move' | 'end') => {
    if (!canPlay) {
      if (phase === 'end' && !over && !sending) {
        say(session.connected ? `Wait for ${seats[state.currentPlayer].name} to play.` : 'Reconnecting. Your turn is safe.');
      }
      return;
    }
    if (effective === 'BLOCK') {
      const last = state.config.size - 2;
      const snap = (v: number) => Math.min(last, Math.max(0, Math.round(v) - 1));
      const next = { row: snap(y), col: snap(x) };
      if (next.row !== anchor?.row || next.col !== anchor?.col) {
        setAnchor(next);
        haptic.tick();
      }
      return;
    }
    if (phase !== 'end') return;
    // Cells are small on phones, so a near miss still counts.
    const near = targets
      .map((t) => ({ to: t.to, d: Math.hypot(t.to.col + 0.5 - x, t.to.row + 0.5 - y) }))
      .sort((a, b) => a.d - b.d)[0];
    void send({ type: 'MOVE', to: near && near.d < 0.85 ? near.to : { row: Math.floor(y), col: Math.floor(x) } });
  };

  if (over && showResult) return <ResultView session={session} onExit={onExit} />;

  const turnTeam = teams[teamOf(state.currentPlayer)];
  const boardSize = Math.floor(Math.min(area.width, area.height));
  const headline = over ? (state.winner ? `Team ${teams[state.winner].name} wins!` : 'Match abandoned')
    : !session.connected ? 'Reconnecting…'
    : acting ? (session.self || Object.values(seats).filter((x) => x.kind === 'HUMAN').length === 1 ? 'Your turn' : `${seats[acting].name}, your turn`)
    : `${seats[state.currentPlayer].name} is thinking`;

  return (
    <SafeAreaView style={s.root}>
      <View style={s.panels}>
        {TEAM_IDS.map((id) => <TeamPanel key={id} id={id} state={state} seats={seats} />)}
      </View>

      <View style={[s.turn, { backgroundColor: over ? color.goldDeep : turnTeam.dark, borderColor: over ? color.gold : turnTeam.main }]}>
        <Txt v="label" numberOfLines={1} style={{ flex: 1 }} testID="turn" accessibilityLiveRegion="polite">{headline}</Txt>
        {!over && session.deadline !== null && <Countdown deadline={session.deadline} />}
        <Pressable accessibilityRole="button" accessibilityLabel="Menu" hitSlop={12} onPress={() => setMenu(true)} style={s.menu}>
          {[0, 1, 2].map((i) => <View key={i} style={s.bar} />)}
        </Pressable>
      </View>

      <View style={s.board} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {boardSize > 0 && (
          <Board
            state={state} size={boardSize} focus={viewer} targets={targets}
            preview={block && { block, valid: !blockError }} onTouch={onTouch}
          />
        )}
        {award && boardSize > 0 && (
          <Accolade key={award.version} rating={award.rating} name={seats[award.by].name} size={boardSize}
            tint={teams[teamOf(award.by)].main} light={teams[teamOf(award.by)].light} />
        )}
        {toast && (
          <Animated.View key={toast.id} entering={FadeInDown.duration(180)} exiting={FadeOut} pointerEvents="none"
            style={[s.toast, { borderColor: toast.bad ? color.bad : color.gold }]}>
            <Txt v="strong" accessibilityLiveRegion="assertive" style={{ textAlign: 'center' }}>{toast.text}</Txt>
          </Animated.View>
        )}
      </View>

      <View style={[s.controls, !acting && { opacity: 0.45 }]} pointerEvents={acting ? 'auto' : 'none'}>
        <Txt v="small" c={blockError ? color.bad : color.muted} style={{ textAlign: 'center' }} testID="hint">
          {hint()}
        </Txt>
        <View style={s.row}>
          {effective === 'BLOCK' && anchor ? (
            <>
              <Button label="Cancel" style={s.flex} onPress={() => { setAnchor(null); setMode('MOVE'); }} />
              <Button label="Rotate" style={s.flex} onPress={() => { haptic.tick(); setOrientation(flip); }} />
              <Button
                label="Place" kind="primary" tint={color.good} style={s.flex} busy={sending} disabled={!!blockError || !canPlay}
                onPress={() => block && send({ type: 'PLACE_BLOCK', block })}
              />
            </>
          ) : (
            <>
              <Button label="Move" kind={effective === 'MOVE' ? 'primary' : 'secondary'} style={s.flex} disabled={!!me?.finished}
                onPress={() => setMode('MOVE')} />
              <Button label={viewer ? `Block (${stock})` : 'Block'} kind={effective === 'BLOCK' ? 'primary' : 'secondary'} style={s.flex}
                disabled={!!me && stock === 0} onPress={() => setMode('BLOCK')} />
            </>
          )}
        </View>
      </View>

      <Sheet open={menu} title="Match menu" onClose={() => setMenu(false)}>
        <Txt c={color.muted}>{leaveNote}</Txt>
        <Button label="Keep playing" kind="primary" onPress={() => setMenu(false)} />
        <Button label={soundOn ? 'Turn sound off' : 'Turn sound on'} onPress={() => setSoundOn(!soundOn)} />
        <Button label="Leave match" onPress={() => { setMenu(false); onExit(); }} />
      </Sheet>
    </SafeAreaView>
  );

  function hint(): string {
    if (!me) {
      const order = state.config.turnSequence;
      const next = [1, 2, 3].map((i) => seats[order[(state.turnIndex + i) % order.length]!].name);
      return over ? ' ' : `Then ${next.join(', ')}`;
    }
    if (blockError) return explain(blockError);
    if (effective === 'MOVE') return `Tap a glowing cell. Home is the ${EDGE[me.goal]} edge.`;
    if (anchor) return 'Drag to adjust, then place. Blocks are permanent.';
    return me.finished ? 'You are home. Tap the board to place a block for your teammate.' : 'Tap the board where the block should go.';
  }
}

const flip = (o: Orientation): Orientation => (o === 'HORIZONTAL' ? 'VERTICAL' : 'HORIZONTAL');

function describe(e: HistoryEntry, name: (p: HistoryEntry['playerId']) => string): string | null {
  const parts: string[] = [];
  if (e.timeout) parts.push(`${name(e.playerId)} ran out of time.`);
  if (e.type === 'MOVE' && e.finished) parts.push(`${name(e.playerId)} is home!`);
  if (e.autoPassed.length > 0) parts.push(`${e.autoPassed.map(name).join(' and ')} could not act and passed.`);
  return parts.join(' ') || null;
}

function Countdown({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <Txt v="label" c={left <= 10 ? color.gold : color.cream} accessibilityLabel={`${left} seconds left`}>{left}s</Txt>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.night, paddingHorizontal: 8, gap: 8, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  panels: { flexDirection: 'row', gap: 8, paddingTop: 6 },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, paddingLeft: 14, paddingRight: 6, minHeight: 42 },
  menu: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', gap: 4 },
  bar: { width: 18, height: 2.5, borderRadius: 2, backgroundColor: color.cream },
  board: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', bottom: 12, maxWidth: '92%', backgroundColor: color.night, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  controls: { gap: 8, paddingBottom: 10, paddingHorizontal: 4 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1, paddingHorizontal: 8 },
});
