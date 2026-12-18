import type { D1Database } from '@cloudflare/workers-types';
import type { Race, RaceDetails, RaceSetup } from '../src/race';

// Only these columns leave the database on public routes.
const publicFields = 'id, name, date, phones, format, station, interval_seconds AS intervalSeconds';

// 32 symbols so every byte maps evenly. O/0 and I/1 are hard to distinguish.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode(exclude?: string) {
  let code: string;
  do {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  } while (code === exclude || !/[A-Z]/.test(code) || !/[0-9]/.test(code));
  return code;
}

async function hash(raceId: string, secret: string) {
  const data = new TextEncoder().encode(raceId + ':' + secret);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

export async function listRaces(db: D1Database) {
  const query = db.prepare(`SELECT ${publicFields} FROM races ORDER BY date DESC, rowid DESC`);
  return (await query.all<Race>()).results;
}

export function getRace(db: D1Database, id: string) {
  return db.prepare(`SELECT ${publicFields} FROM races WHERE id = ?`).bind(id).first<Race>();
}

export async function createRace(db: D1Database, setup: RaceSetup) {
  const id = crypto.randomUUID();
  const ownerToken = crypto.randomUUID();
  const organizerCode = newCode();
  // The organizer can retrieve the invite again, so only this code is stored in clear.
  const joinCode = setup.phones === 2 ? newCode(organizerCode) : null;

  const race = await db
    .prepare(
      `INSERT INTO races (
        id, name, date, phones, format, station, interval_seconds,
        organizer_hash, owner_hash, join_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING ${publicFields}`,
    )
    .bind(
      id,
      setup.name,
      setup.date,
      setup.phones,
      setup.format,
      setup.station,
      setup.intervalSeconds,
      await hash(id, organizerCode),
      await hash(id, ownerToken),
      joinCode,
    )
    .first<Race>();

  return { race, organizerCode, ownerToken, joinCode };
}

export async function joinRace(db: D1Database, code: string) {
  const race = await db
    .prepare(`SELECT ${publicFields} FROM races WHERE join_code = ?`)
    .bind(code)
    .first<Race>();

  if (!race) return null;
  return { race, station: race.station === 'start' ? 'finish' : 'start' };
}

export async function unlockRace(db: D1Database, id: string, code: string) {
  const row = await db
    .prepare(
      `SELECT ${publicFields}, join_code AS joinCode FROM races
      WHERE id = ? AND organizer_hash = ?`,
    )
    .bind(id, await hash(id, code))
    .first<Race & { joinCode: string | null }>();

  if (!row) return null;
  const { joinCode, ...race } = row;
  return { race, joinCode };
}

export async function editRace(db: D1Database, id: string, code: string, details: RaceDetails) {
  return db
    .prepare(
      `UPDATE races SET name = ?, date = ?, interval_seconds = ?
      WHERE id = ? AND organizer_hash = ? RETURNING ${publicFields}`,
    )
    .bind(details.name, details.date, details.intervalSeconds, id, await hash(id, code))
    .first<Race>();
}

export async function deleteRace(db: D1Database, id: string, token: string, adminToken?: string) {
  const isAdmin = Boolean(adminToken) && token === adminToken;
  const result = await db
    .prepare('DELETE FROM races WHERE id = ? AND (owner_hash = ? OR ? = 1)')
    .bind(id, await hash(id, token), Number(isAdmin))
    .run();
  return result.meta.changes > 0;
}
