import { CLASSIC_2V2, createMatch, legalMoves, RATING_STEPS, type GameState } from '@gridlockx/engine';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Board } from '../match/Board';
import { color } from '../theme';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

/** The numbers come from the ruleset, so this page cannot drift from the engine. */
const { size, blocksPerTeam } = CLASSIC_2V2;
const RULES: [string, string][] = [
  ['Get both of you home', 'Blue crosses north to south and south to north. Orange crosses west to east and east to west. Any cell on your far edge will do. The first team with both players home wins.'],
  ['Find your home', 'Each edge has a gate with the shape and number of the pawn it belongs to. Yours says YOUR HOME and glows on your turn. Corner cells count for both edges.'],
  ['One action a turn', 'Move your pawn one cell up, down, left or right, or place one block. You cannot skip.'],
  ['Jump opponents', 'If an opponent is next to you, jump straight over them. If something is behind them, step round them diagonally instead. You cannot jump your teammate.'],
  ['Share your blocks', `Your team has ${blocksPerTeam} blocks between you. Each one covers two cell edges and stays for the whole match. Blocks cannot overlap or cross.`],
  ['Never seal anyone in', 'Every player must always have some route home. A block that would close the last one is refused, and you keep it.'],
  ['Home, but not done', 'When you get home your pawn leaves the board. You keep taking turns, placing blocks for your teammate until your team runs out.'],
  ['Magnifico and Incrediblo', `Place a block that sends the other team ${RATING_STEPS.MAGNIFICO} extra steps round and it is MAGNIFICO. At ${RATING_STEPS.INCREDIBLO} or more it is INCREDIBLO. These are for glory only.`],
];

export default function HowToPlay() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const demo = useMemo<GameState>(() => {
    const s = createMatch('demo');
    s.players.B1.position = { row: 4, col: 5 };
    s.players.O1.position = { row: 5, col: 5 };
    s.blocks = [
      { row: 6, col: 4, orientation: 'HORIZONTAL', by: 'O2', team: 'ORANGE' }, { row: 7, col: 8, orientation: 'VERTICAL', by: 'B2', team: 'BLUE' },
    ];
    return s;
  }, []);
  return (
    <Screen title="How to play" footer={<Button label="Play now" kind="primary" onPress={() => router.replace('/play')} />}>
      <View style={{ alignItems: 'center', gap: 8 }} pointerEvents="none">
        <Board state={demo} size={Math.min(width - 40, 380)} focus="B1" targets={legalMoves(demo, 'B1')} preview={null} onTouch={() => {}} />
        <Txt v="small" c={color.muted} style={{ textAlign: 'center' }}>
          A {size} by {size} board. Blue 1 can take any glowing cell, including the jump over Orange 1.
        </Txt>
      </View>
      {RULES.map(([title, text]) => (
        <View key={title} style={{ gap: 2 }}>
          <Txt v="title" c={color.gold}>{title}</Txt>
          <Txt>{text}</Txt>
        </View>
      ))}
    </Screen>
  );
}
