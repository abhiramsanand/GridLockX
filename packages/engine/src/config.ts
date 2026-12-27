import type { GameState, PlayerId, PlayerState, RulesConfig, TeamId } from './types';

export const PLAYER_IDS: readonly PlayerId[] = ['B1', 'O1', 'B2', 'O2'];
export const TEAM_IDS: readonly TeamId[] = ['BLUE', 'ORANGE'];

export const CLASSIC_2V2: RulesConfig = {
  mode: 'classic-2v2',
  size: 12,
  blocksPerTeam: 16,
  seats: [
    { id: 'B1', team: 'BLUE', start: { row: 0, col: 5 }, goal: 'SOUTH' },
    { id: 'B2', team: 'BLUE', start: { row: 11, col: 6 }, goal: 'NORTH' },
    { id: 'O1', team: 'ORANGE', start: { row: 5, col: 0 }, goal: 'EAST' },
    { id: 'O2', team: 'ORANGE', start: { row: 6, col: 11 }, goal: 'WEST' },
  ],
  turnSequence: ['B1', 'O1', 'B2', 'O2'],
  allowBlocksBesidePawns: true,
};

export const teamOf = (id: PlayerId): TeamId => (id === 'B1' || id === 'B2' ? 'BLUE' : 'ORANGE');
export const opponentOf = (team: TeamId): TeamId => (team === 'BLUE' ? 'ORANGE' : 'BLUE');
export const teammateOf = (id: PlayerId): PlayerId =>
  (({ B1: 'B2', B2: 'B1', O1: 'O2', O2: 'O1' }) as const)[id];

export function createMatch(matchId: string, config: RulesConfig = CLASSIC_2V2): GameState {
  const players = {} as Record<PlayerId, PlayerState>;
  for (const seat of config.seats) {
    players[seat.id] = {
      id: seat.id,
      team: seat.team,
      position: { ...seat.start },
      goal: seat.goal,
      finished: false,
      finishedAt: null,
      stats: { moves: 0, jumps: 0, blocksPlaced: 0, timeouts: 0 },
    };
  }
  return {
    matchId,
    config,
    players,
    blocksRemaining: { BLUE: config.blocksPerTeam, ORANGE: config.blocksPerTeam },
    blocks: [],
    turnIndex: 0,
    currentPlayer: config.turnSequence[0]!,
    status: 'ACTIVE',
    winner: null,
    version: 0,
    lastEntry: null,
    history: [],
  };
}
