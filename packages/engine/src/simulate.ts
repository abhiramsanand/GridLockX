import { legalBlocks } from './blocks';
import { chooseBotAction, createRng, type Rng } from './bot';
import { createMatch } from './config';
import { applyAction, bestStep, resolveTimeout } from './engine';
import { findInconsistencies } from './invariants';
import { legalMoves } from './movement';
import type { GameAction, GameState, TeamId } from './types';

export type SimPolicy = 'BOTS' | 'CHAOS';
export interface SimResult {
  seed: number;
  policy: SimPolicy;
  state: GameState;
  /** Rule inconsistencies found along the way; must be empty. */
  problems: string[];
}

/** Plays a whole match from a seed, checking every state. The same seed always gives the same match. */
export function simulateMatch(seed: number, policy: SimPolicy, maxTurns = 1500): SimResult {
  const rng = createRng(seed);
  let state = createMatch(`sim-${seed}`);
  const problems: string[] = [];
  /** The stronger bots swap sides every seed, so win rates reflect the rules, not the bots. */
  const sharp: TeamId = seed % 2 === 0 ? 'BLUE' : 'ORANGE';
  const report = (what: string) => problems.push(`seed ${seed} v${state.version}: ${what}`);

  while (state.status === 'ACTIVE' && state.version < maxTurns && problems.length === 0) {
    const actionId = `a${state.version}`;
    const before = JSON.stringify(state);
    if (policy === 'CHAOS') {
      const bad = applyAction(state, junkAction(state, rng));
      if (bad.ok) report('an out-of-turn or stale action was accepted');
    }
    const action = policy === 'BOTS'
      ? chooseBotAction(state, state.players[state.currentPlayer].team === sharp ? 'SHARP' : 'CASUAL', rng, actionId)
      : chaosAction(state, rng, actionId);
    const result = action
      ? applyAction(state, action)
      : resolveTimeout(state, state.currentPlayer, state.version, actionId);
    if (JSON.stringify(state) !== before) report('the input state was mutated');
    if (!result.ok) {
      report(`a generated action was rejected: ${result.error.code}`);
      break;
    }
    if (result.state.version !== state.version + 1) report('version did not advance by one');
    state = result.state;
    findInconsistencies(state).forEach(report);
  }
  if (state.status === 'ACTIVE' && problems.length === 0) report('match did not end');
  return { seed, policy, state, problems };
}

/** Half sensible, half random: reaches odd positions yet still ends. */
function chaosAction(state: GameState, rng: Rng, actionId: string): GameAction | null {
  const id = state.currentPlayer;
  const base = { playerId: id, expectedVersion: state.version, actionId };
  const roll = rng();
  if (roll < 0.05) return null; // the clock runs out
  if (state.blocksRemaining[state.players[id].team] > 0 && (roll < 0.4 || state.players[id].finished)) {
    const options = [...legalBlocks(state)];
    const block = options[Math.floor(rng() * options.length)];
    if (block) return { ...base, type: 'PLACE_BLOCK', block };
  }
  const moves = legalMoves(state, id);
  const move = roll < 0.8 ? bestStep(state, id) : moves[Math.floor(rng() * moves.length)];
  return move ? { ...base, type: 'MOVE', to: move.to } : null;
}

function junkAction(state: GameState, rng: Rng): GameAction {
  const order = state.config.turnSequence;
  const wrongTurn = rng() < 0.5;
  return {
    type: 'MOVE',
    playerId: wrongTurn ? order[(state.turnIndex + 1) % order.length]! : state.currentPlayer,
    expectedVersion: wrongTurn ? state.version : state.version - 1,
    actionId: `junk${state.version}`,
    to: { row: Math.floor(rng() * 12), col: Math.floor(rng() * 12) },
  };
}
