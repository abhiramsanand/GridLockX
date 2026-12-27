import {
  buildWalls, DIRECTIONS, inBounds, isOpen, perpendicular, sameCell, step, type WallGrid,
} from './board';
import type { Cell, GameState, PlayerId, PlayerState, RuleError } from './types';

export interface LegalMove {
  to: Cell;
  jump: boolean;
}

/** Finished pawns have left the board and never obstruct (docs/RULES.md, D2). */
export function pawnAt(state: GameState, c: Cell): PlayerState | undefined {
  return Object.values(state.players).find((p) => !p.finished && sameCell(p.position, c));
}

export const wallsOf = (state: GameState): WallGrid => buildWalls(state.config.size, state.blocks);

export function legalMoves(state: GameState, id: PlayerId, walls: WallGrid = wallsOf(state)): LegalMove[] {
  const me = state.players[id];
  const size = state.config.size;
  if (me.finished || state.status !== 'ACTIVE') return [];

  const moves: LegalMove[] = [];
  const add = (to: Cell, jump: boolean) => {
    if (!moves.some((m) => sameCell(m.to, to))) moves.push({ to, jump });
  };

  for (const d of DIRECTIONS) {
    if (!isOpen(walls, size, me.position, d)) continue;
    const next = step(me.position, d);
    const other = pawnAt(state, next);
    if (!other) {
      add(next, false);
      continue;
    }
    if (other.team === me.team) continue; // only opponents can be jumped

    const behind = step(next, d);
    if (isOpen(walls, size, next, d) && !pawnAt(state, behind)) {
      add(behind, true);
      continue;
    }
    for (const side of perpendicular(d)) {
      if (!isOpen(walls, size, next, side)) continue;
      const diagonal = step(next, side);
      if (!pawnAt(state, diagonal)) add(diagonal, true);
    }
  }
  return moves;
}

/** Explains why a move is illegal. Call only once it is known not to be legal. */
export function explainIllegalMove(state: GameState, id: PlayerId, to: Cell): RuleError {
  const from = state.players[id].position;
  if (!inBounds(to, state.config.size)) {
    return { code: 'OUT_OF_BOUNDS', message: 'That cell is outside the board.' };
  }
  if (sameCell(from, to) || pawnAt(state, to)) {
    return { code: 'CELL_OCCUPIED', message: 'A pawn is already standing there.' };
  }
  const direct = DIRECTIONS.find((d) => sameCell(step(from, d), to));
  if (direct && !isOpen(wallsOf(state), state.config.size, from, direct)) {
    return { code: 'BLOCKED_BY_WALL', message: 'A block is in the way.' };
  }
  return { code: 'ILLEGAL_MOVE', message: 'Pawns move one cell up, down, left or right.' };
}
