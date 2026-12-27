import { PLAYER_IDS, teamOf, type Edge, type GameState, type PlayerId, type TeamId } from '@gridlockx/engine';
import { StyleSheet, View } from 'react-native';
import { color, team as teams } from '../theme';
import { Avatar } from '../ui/Avatar';
import { Txt } from '../ui/Txt';
import type { SeatView } from './session';

/** A tiny board with one edge lit: where this player is heading. */
function HomeKey({ goal, tint }: { goal: Edge; tint: string }) {
  const lit = { NORTH: 'borderTopColor', SOUTH: 'borderBottomColor', EAST: 'borderRightColor', WEST: 'borderLeftColor' }[goal];
  const wide = { NORTH: 'borderTopWidth', SOUTH: 'borderBottomWidth', EAST: 'borderRightWidth', WEST: 'borderLeftWidth' }[goal];
  return (
    <View accessible accessibilityLabel={`Home is the ${goal.toLowerCase()} edge`}
      style={{ width: 18, height: 18, borderRadius: 3, borderWidth: 1, borderColor: color.muted, [lit]: tint, [wide]: 5 }} />
  );
}

export function TeamPanel({ id, state, seats }: { id: TeamId; state: GameState; seats: Record<PlayerId, SeatView> }) {
  const t = teams[id];
  const left = state.blocksRemaining[id];
  const total = state.config.blocksPerTeam;
  return (
    <View style={[s.panel, { borderColor: t.main }]}>
      <View style={s.stock} accessible accessibilityLabel={`${t.name} team has ${left} blocks left`}>
        <Txt v="title" c={t.light} testID={`stock-${id}`}>{left}</Txt>
        <View style={s.pips}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={s.slot}><View style={[s.pip, { backgroundColor: i < left ? t.main : color.line }]} /></View>
          ))}
        </View>
      </View>
      {PLAYER_IDS.filter((p) => teamOf(p) === id).map((p) => {
        const seat = seats[p];
        const player = state.players[p];
        const turn = state.status === 'ACTIVE' && state.currentPlayer === p;
        const status = seat.online === false ? 'Offline' : player.finished ? 'Home' : null;
        return (
          <View key={p} style={[s.player, turn && { backgroundColor: t.dark }]}>
            <Avatar id={seat.avatar} size={26} ring={turn ? color.gold : t.main} />
            <Txt v="strong" numberOfLines={1} style={{ flex: 1 }} c={seat.online === false ? color.muted : color.cream}>
              {p[1]} {seat.name}
            </Txt>
            {status
              ? <Txt v="small" c={status === 'Offline' ? color.bad : color.good}>{status}</Txt>
              : <HomeKey goal={player.goal} tint={t.main} />}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { flex: 1, backgroundColor: color.surface, borderRadius: 14, borderTopWidth: 3, padding: 6, gap: 3 },
  stock: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  pips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 3 },
  // Eight to a row, so a full stock is always two even rows.
  slot: { width: '12.5%', paddingRight: 3 },
  pip: { height: 5, borderRadius: 1.5 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 2, borderRadius: 8 },
});
