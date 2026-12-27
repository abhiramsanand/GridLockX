import type { LobbyErrorCode, Reply } from '@gridlockx/protocol';

/** Expected refusals are values, not exceptions, so that clients always learn why. */
export const refuse = (code: LobbyErrorCode, message: string): Reply<never> => ({ ok: false, error: { code, message } });
