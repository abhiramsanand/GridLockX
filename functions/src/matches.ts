import {
  abandonMatch, applyAction, parseAction, PLAYER_IDS, resolveTimeout, teamOf, type ActionResult,
} from '@gridlockx/engine';
import {
  ABANDON_AFTER, AWAY_AFTER, AWAY_TURN_MS, TIMEOUT_GRACE_MS, TURN_MS, type MatchDoc, type MoveDoc, type Reply,
} from '@gridlockx/protocol';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { refuse } from './reply';

const matchRef = (db: Firestore, id: string) => db.collection('matches').doc(id);

/**
 * Plays one action against the authoritative state. Firestore retries the transaction if the
 * match changes underneath it, so of two simultaneous actions exactly one is accepted and the
 * other is re-evaluated against the new state and told why it failed.
 */
export const submitAction = (
  db: Firestore, uid: string, matchId: string, input: unknown,
): Promise<Reply<{ version: number; duplicate: boolean }>> =>
  db.runTransaction(async (tx) => {
    const match = (await tx.get(matchRef(db, matchId))).data() as MatchDoc | undefined;
    if (!match || !match.memberUids.includes(uid)) return refuse('MATCH_NOT_FOUND', 'That match does not exist.');
    const action = parseAction(input);
    if (!action) return { ok: false, error: { code: 'MALFORMED_ACTION', message: 'That action is not valid.' } };
    if (match.seats[action.playerId].uid !== uid) return refuse('NOT_YOUR_PAWN', 'You can only play your own pawn.');

    const earlier = (await tx.get(matchRef(db, matchId).collection('moves').doc(action.actionId))).data() as MoveDoc | undefined;
    if (earlier) {
      // A retry after a lost reply is a success; anyone else reusing the id is not.
      if (earlier.uid === uid) return { ok: true, version: earlier.version, duplicate: true };
      return { ok: false, error: { code: 'DUPLICATE_ACTION', message: 'That action was already played.' } };
    }
    const result = applyAction(match.state, action);
    if (!result.ok) return result;
    save(db, tx, matchId, match, result, uid);
    return { ok: true, version: result.state.version, duplicate: false };
  });

/** Expires the current turn if, by the server's clock, its time is up. Safe to call repeatedly. */
export const expireTurn = (
  db: Firestore, matchId: string, version: number, uid: string | null,
): Promise<Reply<{ applied: boolean }>> =>
  db.runTransaction(async (tx) => {
    const match = (await tx.get(matchRef(db, matchId))).data() as MatchDoc | undefined;
    if (!match || (uid !== null && !match.memberUids.includes(uid))) {
      return refuse('MATCH_NOT_FOUND', 'That match does not exist.');
    }
    const { state } = match;
    const due = match.status === 'ACTIVE' && state.version === version && Date.now() >= match.turnDeadline + TIMEOUT_GRACE_MS;
    if (!due) return { ok: true, applied: false };
    const result = resolveTimeout(state, state.currentPlayer, version, `timeout-${version}`);
    if (!result.ok) return result;
    save(db, tx, matchId, match, result, null);
    return { ok: true, applied: true };
  });

function save(
  db: Firestore, tx: Transaction, matchId: string, match: MatchDoc, result: ActionResult & { ok: true }, uid: string | null,
): void {
  const { entry } = result;
  const now = Date.now();
  const missed = { ...match.missed, [entry.playerId]: entry.timeout ? match.missed[entry.playerId] + 1 : 0 };
  const idleTurns = entry.timeout ? match.idleTurns + 1 : 0;
  // History lives in the moves subcollection, which keeps the live document small.
  let state = { ...result.state, history: [] as typeof result.state.history };
  if (idleTurns >= ABANDON_AFTER) state = abandonMatch(state);

  tx.set(matchRef(db, matchId), {
    ...match,
    state,
    status: state.status,
    endedAt: state.status === 'ACTIVE' ? null : now,
    turnDeadline: now + (missed[state.currentPlayer] >= AWAY_AFTER ? AWAY_TURN_MS : TURN_MS),
    missed,
    idleTurns,
  } satisfies MatchDoc);
  tx.create(matchRef(db, matchId).collection('moves').doc(entry.actionId), {
    version: entry.version, uid, entry, at: now,
  } satisfies MoveDoc);

  if (state.status === 'COMPLETED') {
    for (const id of PLAYER_IDS) {
      tx.set(db.collection('users').doc(match.seats[id].uid), {
        stats: { played: FieldValue.increment(1), won: FieldValue.increment(teamOf(id) === state.winner ? 1 : 0) },
      }, { merge: true });
    }
  }
}

/** Backstop for when no client is connected to claim timeouts, plus cleanup of expired rooms. */
export async function sweep(db: Firestore): Promise<{ expired: number; roomsDeleted: number }> {
  const now = Date.now();
  const due = await db.collection('matches')
    .where('status', '==', 'ACTIVE').where('turnDeadline', '<', now - TIMEOUT_GRACE_MS).limit(200).get();
  const results = await Promise.allSettled(
    due.docs.map((d) => expireTurn(db, d.id, (d.data() as MatchDoc).state.version, null)),
  );
  for (const r of results) if (r.status === 'rejected') console.error('Could not expire a turn', r.reason);
  const stale = await db.collection('rooms').where('expiresAt', '<', now).limit(200).get();
  const batch = db.batch();
  stale.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return {
    expired: results.filter((r) => r.status === 'fulfilled' && r.value.ok && r.value.applied).length,
    roomsDeleted: stale.size,
  };
}
