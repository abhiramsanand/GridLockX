import { describe, expect, it } from 'vitest';
import { applyAction, createMatch, resolveTimeout, simulateMatch, type GameAction } from '../src/index';

export function runSimulations(firstSeed: number, count: number) {
  describe.each(['BOTS', 'CHAOS'] as const)('%s matches', (policy) => {
    it(`${count} matches end with no inconsistency`, { timeout: 60_000 }, () => {
      for (let seed = firstSeed; seed < firstSeed + count; seed++) {
        const { problems, state } = simulateMatch(seed, policy);
        expect(problems).toEqual([]);
        expect(state.winner).not.toBeNull();
      }
    });
    it('are deterministic and can be rebuilt from their history', { timeout: 60_000 }, () => {
      const { state } = simulateMatch(firstSeed, policy);
      expect(simulateMatch(firstSeed, policy).state).toEqual(state);
      let replay = createMatch(state.matchId);
      for (const h of state.history) {
        const base = { playerId: h.playerId, expectedVersion: replay.version, actionId: h.actionId };
        const r = h.timeout || h.type === 'PASS'
          ? resolveTimeout(replay, h.playerId, replay.version, h.actionId)
          : applyAction(replay, (h.type === 'MOVE' ? { ...base, type: 'MOVE', to: h.to } : { ...base, type: 'PLACE_BLOCK', block: h.block }) as GameAction);
        if (!r.ok) throw new Error(r.error.message);
        replay = r.state;
      }
      expect(replay).toEqual(state);
    });
  });
}
