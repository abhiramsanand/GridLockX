import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { MatchView } from '../../match/MatchView';
import { call } from '../../online/firebase';
import { useOnlineMatch } from '../../online/useOnlineMatch';
import { color } from '../../theme';
import { RequireGoogle } from '../../ui/GoogleSignIn';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { Txt } from '../../ui/Txt';

export default function MatchRoute() {
  return <RequireGoogle title="Match"><OnlineMatchScreen /></RequireGoogle>;
}

function OnlineMatchScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [error, setError] = useState<string | null>(null);
  const rematch = useCallback(async (code: string) => {
    const reply = await call('rematch', { code });
    if (reply.ok) router.replace({ pathname: '/room/[code]', params: { code } });
    else setError(reply.error.message);
  }, [router]);
  const match = useOnlineMatch(id, rematch);

  if (error || match.status === 'GONE') {
    return (
      <Screen title="Match">
        <Txt c={color.muted}>{error ?? 'This match is not available.'}</Txt>
        <Button label="Return to home" kind="primary" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  if (match.status === 'LOADING') return <Screen title="Match"><Txt c={color.muted}>Joining the match…</Txt></Screen>;
  return (
    <MatchView session={match.session} onExit={() => router.replace('/')}
      leaveNote="The match goes on without you: when your clock runs out, your pawn takes its shortest step. Return to your room from the home screen to carry on." />
  );
}
