import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import type { RaceSetup } from '../src/race';
import worker, { type Env } from './index';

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

beforeAll(async () => {
  // Exercise actual D1 queries in an isolated, in-memory Workers environment.
  platform = await getPlatformProxy<Env>({ persist: false, remoteBindings: false, envFiles: [] });
  env = { DB: platform.env.DB, API_LIMIT: platform.env.API_LIMIT };
  const schema = readFileSync('migrations/0001_races.sql', 'utf8');
  await env.DB.prepare(schema).run();
});

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM races').run();
});
afterAll(() => platform.dispose());

function request(method: string, path: string, data?: unknown, token?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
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
  for (const code of [organizerCode, joinCode]) {
    expect(code).toMatch(/^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{8}$/);
  }
  expect(joinCode).not.toBe(organizerCode);
  const path = '/races/' + race.id;
  expect(await (await request('GET', '/races')).json()).toEqual([race]);
  expect(await (await request('GET', path)).json()).toEqual(race);
  const station = await request('POST', '/join', { code: joinCode });
  expect(await station.json()).toEqual({ race, station: 'start' });
  const unlocked = await request('POST', path + '/unlock', { code: organizerCode });
  expect(await unlocked.json()).toEqual({ race, joinCode });
  expect((await request('POST', path + '/unlock', { code: joinCode })).status).toBe(403);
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
