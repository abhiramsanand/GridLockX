import {
  applyAction, chooseBotAction, createMatch, createRng, rateLastAction, resolveTimeout, type PlayerId, type Rng,
} from '@gridlockx/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ACCOLADE_MS } from './Accolade';
import type { MatchSession, SeatKind, SeatView } from './session';

const BOT_DELAY_MS = 750;
const fresh = () => ({ state: createMatch(`local-${Date.now()}`), startedAt: Date.now(), endedAt: null as number | null });

/** Runs a match on this device: any mix of people sharing the phone and bots. */
export function useLocalMatch(kinds: Record<PlayerId, SeatKind>, seats: Record<PlayerId, SeatView>, paused: boolean): MatchSession {
  const [match, setMatch] = useState(fresh);
  const rng = useRef<Rng | null>(null);
  const { state } = match;
  const kind = kinds[state.currentPlayer];
  const active = state.status === 'ACTIVE';

  const accept = useCallback((next: typeof state) => {
    setMatch((m) => ({ ...m, state: next, endedAt: next.status === 'ACTIVE' ? null : Date.now() }));
  }, []);

  useEffect(() => {
    if (!active || kind === 'HUMAN' || paused) return;
    const rating = rateLastAction(state);
    const timer = setTimeout(() => {
      rng.current ??= createRng(Date.now());
      const actionId = `v${state.version}`;
      const action = chooseBotAction(state, kind, rng.current, actionId);
      const result = action
        ? applyAction(state, action)
        : resolveTimeout(state, state.currentPlayer, state.version, actionId);
      if (result.ok) accept(result.state);
      else console.error('Bot action rejected', result.error);
    }, BOT_DELAY_MS + (rating ? ACCOLADE_MS[rating] : 0));
    return () => clearTimeout(timer);
  }, [accept, active, kind, paused, state]);

  return {
    ...match,
    seats,
    acting: active && kind === 'HUMAN' ? state.currentPlayer : null,
    self: null,
    play: async (choice) => {
      const result = applyAction(state, {
        ...choice, playerId: state.currentPlayer, expectedVersion: state.version, actionId: `v${state.version}`,
      });
      if (!result.ok) return result.error;
      accept(result.state);
      return null;
    },
    deadline: null,
    connected: true,
    rematch: () => setMatch(fresh()),
  };
}
