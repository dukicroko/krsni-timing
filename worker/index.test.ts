import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import type { RaceSetup } from '../src/race';
import worker, { type Env } from './index';
import { authorizeStation } from './races';

const setup: RaceSetup = {
  name: 'Kozjak DH',
  date: '2026-07-14',
  phones: 2,
  station: 'finish',
  format: 'qualification',
  intervalSeconds: 60,
};

let platform: PlatformProxy<Env>;
let env: Env;
let client = 0;

beforeAll(async () => {
  // Exercise actual D1 queries in an isolated, in-memory Workers environment.
  platform = await getPlatformProxy<Env>({ persist: false, remoteBindings: false, envFiles: [] });
  env = { DB: platform.env.DB, API_LIMIT: platform.env.API_LIMIT };
  const schema = readFileSync('migrations/0001_races.sql', 'utf8');
  await env.DB.prepare(schema).run();
});

beforeEach(async () => {
  // Give each test its own rate limit bucket on the shared in-memory Worker.
  client++;
  await env.DB.prepare('DELETE FROM races').run();
});
afterAll(() => platform.dispose());

function request(method: string, path: string, data?: unknown, token?: string) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'CF-Connecting-IP': '192.0.2.' + client,
  });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const body = JSON.stringify(data);
  return worker.fetch(new Request('https://test.local/api' + path, { method, headers, body }), env);
}

async function create(data = setup) {
  const response = await request('POST', '/races', data);
  expect(response.status).toBe(201);
  return response.json();
}

it('shares only public fields and gives the second phone the opposite station', async () => {
  const { race, organizerCode, joinCode } = await create();
  expect(race).toEqual({ ...setup, id: expect.any(String) });
  expect(organizerCode).toMatch(/^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{8}$/);
  expect(joinCode).toMatch(/^\d{6}$/);
  const path = '/races/' + race.id;
  expect(await (await request('GET', '/races')).json()).toEqual([race]);
  expect(await (await request('GET', path)).json()).toEqual(race);
  const station = await request('POST', '/join', { code: joinCode });
  const session = await station.json();
  expect(session).toEqual({ race, station: 'start', token: expect.any(String) });
  expect(await authorizeStation(env.DB, race.id, session.token)).toBe('start');
  expect(await authorizeStation(env.DB, race.id, joinCode)).toBeNull();
  expect((await request('POST', '/join', { code: organizerCode })).status).toBe(403);
  const unlocked = await request('POST', path + '/unlock', { code: organizerCode });
  expect(await unlocked.json()).toEqual({ race, joinCode });
  expect((await request('POST', path + '/unlock', { code: joinCode })).status).toBe(403);
});

it('only the organizer can replace the PIN and revoke existing station sessions', async () => {
  const { race, organizerCode, joinCode } = await create({ ...setup, station: 'start' });
  const other = await create();
  expect(other.joinCode).not.toBe(joinCode);
  const path = '/races/' + race.id + '/pin';
  const session = await (await request('POST', '/join', { code: joinCode })).json();
  expect(await authorizeStation(env.DB, race.id, session.token)).toBe('finish');
  expect(await authorizeStation(env.DB, other.race.id, session.token)).toBeNull();
  for (const token of [undefined, joinCode, session.token, other.organizerCode]) {
    expect((await request('POST', path, undefined, token)).status).toBe(403);
  }

  const rotated = await request('POST', path, undefined, organizerCode);
  expect(rotated.status).toBe(200);
  const { joinCode: replacement } = await rotated.json();
  expect(replacement).toMatch(/^\d{6}$/);
  expect(replacement).not.toBe(joinCode);
  expect((await request('POST', '/join', { code: joinCode })).status).toBe(403);
  expect(await authorizeStation(env.DB, race.id, session.token)).toBeNull();
  const next = await (await request('POST', '/join', { code: replacement })).json();
  expect(await authorizeStation(env.DB, race.id, next.token)).toBe('finish');
});

it('accepts pre-PIN links and preserves leading zeroes on numeric PINs', async () => {
  const { race } = await create();
  for (const code of ['ABCD2345', '000123']) {
    await env.DB.prepare('UPDATE races SET join_code = ? WHERE id = ?').bind(code, race.id).run();
    const response = await request('POST', '/join', { code });
    expect(await response.json()).toEqual({ race, station: 'start', token: expect.any(String) });
  }
  for (const code of [123456, '12345', '1234567', 'ABC123']) {
    expect((await request('POST', '/join', { code })).status).toBe(400);
  }
});

it('rejects invalid setups and never issues a station invite for a solo event', async () => {
  expect((await request('POST', '/races', { ...setup, station: 'solo' })).status).toBe(400);
  const oversized = { ...setup, extra: 'x'.repeat(4097) };
  expect((await request('POST', '/races', oversized)).status).toBe(400);
  const plainText = new Request('https://test.local/api/races', {
    method: 'POST',
    body: JSON.stringify(setup),
  });
  expect((await worker.fetch(plainText, env)).status).toBe(400);
  const solo = await create({ ...setup, phones: 1, station: 'solo' });
  expect(solo.joinCode).toBeNull();
  const pin = await request(
    'POST',
    '/races/' + solo.race.id + '/pin',
    undefined,
    solo.organizerCode,
  );
  expect(pin.status).toBe(403);
});

it('keeps edits and deletions separate, scoped to one race', async () => {
  const { race, ownerToken, organizerCode, joinCode } = await create();
  const other = await create();
  const path = '/races/' + race.id;
  const changes = { name: 'Mosor', date: setup.date, intervalSeconds: 30 };
  expect((await request('PATCH', path, changes, joinCode)).status).toBe(403);
  expect((await request('PATCH', path, changes, other.organizerCode)).status).toBe(403);
  const edited = await request('PATCH', path, { ...changes, station: 'solo' }, organizerCode);
  expect(await edited.json()).toEqual({ ...race, ...changes });
  for (const token of [undefined, joinCode, organizerCode, other.ownerToken]) {
    expect((await request('DELETE', path, undefined, token)).status).toBe(403);
  }
  expect((await request('DELETE', path, undefined, ownerToken)).status).toBe(204);
  expect((await request('GET', path)).status).toBe(404);
  expect((await request('POST', '/join', { code: joinCode })).status).toBe(403);
  env.ADMIN_TOKEN = crypto.randomUUID();
  expect(
    (await request('DELETE', '/races/' + other.race.id, undefined, env.ADMIN_TOKEN)).status,
  ).toBe(204);
});

it('rate limits code guesses without locking out spectators', async () => {
  const blocked = { ...env, API_LIMIT: { limit: async () => ({ success: false }) } };
  const join = new Request('https://test.local/api/join', { method: 'POST' });
  expect((await worker.fetch(join, blocked)).status).toBe(429);
  expect((await worker.fetch(new Request('https://test.local/api/races'), blocked)).status).toBe(
    200,
  );
});
