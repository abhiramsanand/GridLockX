import { teamOf, type PlayerId } from '@gridlockx/engine';
import type { Api, RoomDoc } from '@gridlockx/protocol';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { call } from '../../online/firebase';
import { useConnection, useLiveDoc, usePresence, useUid } from '../../online/hooks';
import { useProfile } from '../../profile';
import { color, team as teams } from '../../theme';
import { Avatar } from '../../ui/Avatar';
import { RequireGoogle } from '../../ui/GoogleSignIn';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { Txt } from '../../ui/Txt';

export default function RoomRoute() {
  return <RequireGoogle title="Game lobby"><Room /></RequireGoogle>;
}

function Room() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { setLastRoom } = useProfile();
  const uid = useUid();
  const room = useLiveDoc<RoomDoc>(`rooms/${code}`);
  const { connected } = useConnection(uid);
  const online = usePresence(room.status === 'READY' ? room.data.memberUids : []);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (room.status === 'GONE') setLastRoom(null);
    // setLastRoom is recreated with the profile; only the room matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.status]);

  if (room.status === 'GONE') {
    return (
      <Screen title="Room closed">
        <Txt c={color.muted}>This room has closed, or the host removed you from it.</Txt>
        <Button label="Find another room" kind="primary" onPress={() => router.replace('/friends')} />
      </Screen>
    );
  }
  if (room.status === 'LOADING' || !uid) {
    return <Screen title={`Room ${code}`}><Txt c={color.muted}>Opening the room…</Txt></Screen>;
  }
  const { seats, hostUid, matchId, status } = room.data;
  if (status === 'IN_MATCH' && matchId) return <Redirect href={{ pathname: '/match/[id]', params: { id: matchId } }} />;

  const mine = Object.values(seats).find((x) => x?.uid === uid);
  const host = hostUid === uid;
  const taken = Object.values(seats).filter(Boolean).length;
  const ready = Object.values(seats).filter((x) => x?.ready).length;

  const act = async <K extends keyof Api>(name: K, data: Api[K][0]) => {
    setBusy(name);
    setNote(null);
    const reply = await call(name, data);
    setBusy(null);
    if (!reply.ok) setNote(reply.error.message);
    return reply.ok;
  };
  const invite = () => {
    const link = Linking.createURL('/friends', { queryParams: { code } });
    Share.share({ message: `Join my GridLockX room. Code: ${code}\n${link}` }).catch(() => setNote('Sharing is not available here. Copy the code instead.'));
  };

  return (
    <Screen title="Game lobby" footer={<>
      {note && <Txt c={color.bad} accessibilityLiveRegion="assertive">{note}</Txt>}
      {host && (
        <Button label={ready === 4 ? 'Start match' : `Waiting for players (${ready} of 4 ready)`} kind="primary" disabled={ready !== 4}
          busy={busy === 'startMatch'} onPress={() => act('startMatch', { code })} />
      )}
      <Button label={mine?.ready ? 'Not ready' : 'I’m ready'} kind={host || mine?.ready ? 'secondary' : 'primary'} tint={color.good}
        busy={busy === 'setReady'} onPress={() => act('setReady', { code, ready: !mine?.ready })} />
      <Button label="Leave room" kind="quiet" busy={busy === 'leaveRoom'} onPress={async () => {
        if (await act('leaveRoom', { code })) {
          setLastRoom(null);
          router.replace('/');
        }
      }} />
    </>}>
      <View style={s.code}>
        <Txt v="small" c={color.muted}>Room code</Txt>
        <Txt v="display" style={{ letterSpacing: 8 }} selectable testID="room-code">{code}</Txt>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Copy" style={{ flex: 1 }} onPress={() => Clipboard.setStringAsync(code)} />
          <Button label="Invite friends" style={{ flex: 1 }} onPress={invite} />
        </View>
      </View>
      {!connected && <Txt c={color.gold}>Connecting…</Txt>}
      {(['BLUE', 'ORANGE'] as const).map((teamId) => (
        <View key={teamId} style={{ gap: 8 }}>
          <Txt v="label" c={teams[teamId].light}>Team {teams[teamId].name}</Txt>
          {(['B1', 'B2', 'O1', 'O2'] as PlayerId[]).filter((p) => teamOf(p) === teamId).map((p) => {
            const seat = seats[p];
            const t = teams[teamId];
            if (!seat) {
              return (
                <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Move to ${t.name} player ${p[1]}`} disabled={busy !== null}
                  onPress={() => act('changeSeat', { code, seat: p })} style={[s.seat, { borderStyle: 'dashed', borderColor: t.dark }]}>
                  <Txt c={color.muted} style={{ flex: 1 }}>{t.name} player {p[1]} is open</Txt>
                  <Txt v="strong" c={t.light}>Sit here</Txt>
                </Pressable>
              );
            }
            const away = seat.uid !== uid && online[seat.uid] === false;
            return (
              <View key={p} style={[s.seat, { borderColor: t.main, backgroundColor: t.wash }]}>
                <Avatar id={seat.avatar} size={40} ring={t.main} />
                <View style={{ flex: 1 }}>
                  <Txt v="label" numberOfLines={1}>{seat.name}{seat.uid === uid ? ' (you)' : ''}</Txt>
                  <Txt v="small" c={away ? color.bad : color.muted}>{away ? 'Offline' : `${t.name} player ${p[1]}${seat.uid === hostUid ? ', host' : ''}`}</Txt>
                </View>
                {host && seat.uid !== uid && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${seat.name}`} hitSlop={12} disabled={busy !== null}
                    onPress={() => act('leaveRoom', { code, removeUid: seat.uid })}>
                    <Txt v="small" c={color.muted}>Remove</Txt>
                  </Pressable>
                )}
                <Txt v="strong" c={seat.ready ? color.good : color.muted}>{seat.ready ? 'Ready' : 'Not ready'}</Txt>
              </View>
            );
          })}
        </View>
      ))}
      {taken < 4 && <Txt v="small" c={color.muted}>{4 - taken === 1 ? 'One seat is' : `${4 - taken} seats are`} still open.</Txt>}
    </Screen>
  );
}
const s = StyleSheet.create({
  code: { backgroundColor: color.surface, borderRadius: 16, padding: 16, gap: 8, alignItems: 'center' },
  seat: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 12, minHeight: 58 },
});
