import type { D1Database } from '@cloudflare/workers-types';
import type { Race, RaceDetails, RaceSetup } from '../src/race';

// Only these columns leave the database on public routes.
const publicFields = 'id, name, date, phones, format, station, interval_seconds AS intervalSeconds';

// 32 symbols so every byte maps evenly. O/0 and I/1 are hard to distinguish.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newOrganizerCode() {
  let code: string;
  do {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  } while (!/[A-Z]/.test(code) || !/[0-9]/.test(code));
  return code;
}

function newPin() {
  // Use only complete groups of ten so each digit has the same chance.
  let pin = '';
  while (pin.length < 6) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    for (const byte of bytes) {
      if (byte < 250) pin += byte % 10;
    }
  }
  return pin.slice(0, 6);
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
  const organizerCode = newOrganizerCode();
  const ownerHash = await hash(id, ownerToken);
  const organizerHash = await hash(id, organizerCode);
  // The unique constraint also handles two organizers creating events simultaneously.
  const insert = db.prepare(
    `INSERT INTO races (
        id, name, date, phones, format, station, interval_seconds,
        organizer_hash, owner_hash, join_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(join_code) DO NOTHING
      RETURNING ${publicFields}`,
  );
  for (let attempt = 0; attempt < 8; attempt++) {
    const joinCode = setup.phones === 2 ? newPin() : null;
    const race = await insert
      .bind(
        id,
        setup.name,
        setup.date,
        setup.phones,
        setup.format,
        setup.station,
        setup.intervalSeconds,
        organizerHash,
        ownerHash,
        joinCode,
      )
      .first<Race>();
    if (race) return { race, organizerCode, ownerToken, joinCode };
  }
  throw new Error('No available station PIN');
}

type StationAccess = {
  ownerHash: string;
  joinCode: string;
  station: 'start' | 'finish';
};

// Rotating the PIN revokes station sessions. Only the server knows the owner hash.
async function stationAccess(id: string, { ownerHash, joinCode, station }: StationAccess) {
  const token = await hash(id, 'station:' + joinCode + ':' + ownerHash);
  return { station: station === 'start' ? ('finish' as const) : ('start' as const), token };
}

export async function joinRace(db: D1Database, code: string) {
  const row = await db
    .prepare(
      `SELECT ${publicFields}, owner_hash AS ownerHash, join_code AS joinCode
              FROM races WHERE join_code = ?`,
    )
    .bind(code)
    .first<Race & StationAccess>();

  if (!row) return null;
  const { ownerHash, joinCode, ...race } = row;
  const access = await stationAccess(race.id, { ownerHash, joinCode, station: race.station });
  return { race, ...access };
}

export async function authorizeStation(db: D1Database, id: string, token: string) {
  const row = await db
    .prepare(
      `SELECT owner_hash AS ownerHash, join_code AS joinCode, station
              FROM races WHERE id = ? AND join_code IS NOT NULL`,
    )
    .bind(id)
    .first<StationAccess>();
  if (!row) return null;
  const access = await stationAccess(id, row);
  return access.token === token ? access.station : null;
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

export async function rotatePin(db: D1Database, id: string, code: string) {
  const access = await unlockRace(db, id, code);
  if (!access?.joinCode) return null;
  const rotate = db.prepare(
    `UPDATE OR IGNORE races SET join_code = ? WHERE id = ? AND join_code = ?
     RETURNING join_code AS joinCode`,
  );
  for (let attempt = 0; attempt < 8; attempt++) {
    const pin = newPin();
    if (pin === access.joinCode) continue;
    const result = await rotate.bind(pin, id, access.joinCode).first<{ joinCode: string }>();
    if (result) return result;
  }
  throw new Error('No available station PIN');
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
