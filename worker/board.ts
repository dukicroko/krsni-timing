import type { D1Database } from '@cloudflare/workers-types';
import { applyCommand, initialBoard } from '../src/board/engine';
import type { Action, Board, Command } from '../src/board/types';
import type { Race } from '../src/race';
import { rememberRiders } from './directory';
import { authorizeStation, unlockRace } from './races';

export async function roleFor(db: D1Database, id: string, token: string) {
  if (/^[A-Z0-9]{8}$/.test(token)) {
    return (await unlockRace(db, id, token)) ? 'organizer' : null;
  }
  return authorizeStation(db, id, token);
}

type Role = NonNullable<Awaited<ReturnType<typeof roleFor>>>;

const permissions: Record<Exclude<Role, 'organizer'>, Action['type'][]> = {
  start: ['arm', 'start', 'dns', 'undoStart', 'undoDns', 'dnf', 'undoDnf'],
  finish: ['finish', 'assign', 'undoFinish', 'reassign', 'discard', 'dnf', 'undoDnf'],
};

export function allowed(role: Role, action: Action) {
  return role === 'organizer' || permissions[role].includes(action.type);
}

// The shared engine validates the rest of each action before it is committed.
export function isCommand(value: unknown): value is Command {
  if (typeof value !== 'object' || !value) return false;
  const { id, at, phase, action } = value as Command;
  return (
    typeof id === 'string' &&
    /^[a-f0-9-]{36}$/.test(id) &&
    Number.isSafeInteger(at) &&
    at > 0 &&
    at <= Date.now() + 86_400_000 &&
    typeof phase === 'string' &&
    !!action &&
    typeof action.type === 'string'
  );
}

export async function readBoard(db: D1Database, race: Race, since?: string | null) {
  const row = await db
    .prepare(
      `
    SELECT CASE WHEN revision = ? THEN NULL ELSE state END AS state
    FROM race_boards WHERE race_id = ?
  `,
    )
    .bind(since ?? '', race.id)
    .first<{ state: string | null }>();
  if (!row) return since === '0' ? undefined : initialBoard(race);
  return row.state ? (JSON.parse(row.state) as Board) : undefined;
}

async function recorded(db: D1Database, raceId: string, actionId: string) {
  return db
    .prepare('SELECT revision FROM race_actions WHERE race_id = ? AND action_id = ?')
    .bind(raceId, actionId)
    .first();
}

export async function commitCommand(db: D1Database, race: Race, role: Role, command: Command) {
  // A retry can arrive after the write succeeded but the phone missed the reply.
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = (await readBoard(db, race))!;
    if (await recorded(db, race.id, command.id)) {
      return { board: await readBoard(db, race), status: 200 };
    }
    let board: Board;
    try {
      board = applyCommand(race, current, command);
    } catch {
      return { board: current, status: 409 };
    }
    board.revision = current.revision + 1;
    try {
      // D1 batches are transactional. The unique revision prevents a second
      // phone from overwriting a concurrent tap based on an older snapshot.
      await db.batch([
        db
          .prepare(
            `
          INSERT INTO race_actions (race_id, revision, action_id, role, payload)
          VALUES (?, ?, ?, ?, ?)
        `,
          )
          .bind(race.id, board.revision, command.id, role, JSON.stringify(command)),
        db
          .prepare(
            `
          INSERT INTO race_boards (race_id, revision, state) VALUES (?, ?, ?)
          ON CONFLICT(race_id) DO UPDATE SET revision = excluded.revision, state = excluded.state
        `,
          )
          .bind(race.id, board.revision, JSON.stringify(board)),
        ...rememberRiders(db, command.action),
      ]);
      return { board, status: 200 };
    } catch (error) {
      // Replay a racing write against the new snapshot, never retry unrelated failures.
      if (!(
        error instanceof Error && error.message.includes('UNIQUE constraint failed: race_actions')
      ))
        throw error;
    }
  }
  return { board: await readBoard(db, race), status: 503 };
}
