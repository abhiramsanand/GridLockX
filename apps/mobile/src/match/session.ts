import type { BotLevel, Block, Cell, GameState, PlayerId, RuleError } from '@gridlockx/engine';
import type { LobbyErrorCode, Profile } from '@gridlockx/protocol';

export interface SeatView extends Profile {
  kind: 'HUMAN' | 'BOT' | 'REMOTE';
  /** undefined when presence does not apply, as in offline play. */
  online?: boolean;
}
export type Choice = { type: 'MOVE'; to: Cell } | { type: 'PLACE_BLOCK'; block: Block };
export type PlayError = Omit<RuleError, 'code'> & { code: RuleError['code'] | LobbyErrorCode | 'OFFLINE' | 'SIGNED_OUT' };

/** What the match screen needs, whether the match is on this device or on the server. */
export interface MatchSession {
  state: GameState;
  seats: Record<PlayerId, SeatView>;
  /** The player this device may act for right now, if any. */
  acting: PlayerId | null;
  /** The player this device belongs to online; null when several people share it. */
  self: PlayerId | null;
  /** Resolves to null on success, or the reason for refusal. */
  play: (choice: Choice) => Promise<PlayError | null>;
  /** Milliseconds on this device's clock, or null without a turn timer. */
  deadline: number | null;
  startedAt: number;
  endedAt: number | null;
  connected: boolean;
  rematch: () => void;
}
export type SeatKind = 'HUMAN' | BotLevel;
