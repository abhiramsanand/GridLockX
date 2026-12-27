import { expect, it } from 'vitest';
import { chooseBotAction, createMatch, createRng, simulateMatch } from '../src/index';

it('makes SHARP clearly stronger than CASUAL, whichever side it plays', { timeout: 60_000 }, () => {
  let sharpWins = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { winner } = simulateMatch(seed, 'BOTS').state;
    if (winner === (seed % 2 === 0 ? 'BLUE' : 'ORANGE')) sharpWins++;
  }
  expect(sharpWins).toBeGreaterThanOrEqual(26);
});

it('repeats its choice for the same seed', () => {
  const pick = () => chooseBotAction(createMatch('m'), 'CASUAL', createRng(5), 'a');
  expect(pick()).toEqual(pick());
});
