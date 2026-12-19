import type { D1Database } from '@cloudflare/workers-types';
import migration from '../migrations/0002_race_day.sql?raw';

// Git-connected Workers Builds deploy code without invoking the D1 migration CLI.
// Bootstrap only these additive, idempotent tables once per Worker instance.
const initialized = new WeakSet<D1Database>();

export async function ensureRaceDayTables(db: D1Database) {
  if (initialized.has(db)) return;
  const statements = migration.split(';').filter((sql) => sql.trim());
  await db.batch(statements.map((sql) => db.prepare(sql)));
  initialized.add(db);
}
