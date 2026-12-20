import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import type { Action, Command, Rider } from '../src/board/types';
import worker, { type Env } from './index';
import { createRace, joinRace } from './races';

let platform: PlatformProxy<Env>;
let env: Env;
let id: string;
let organizer: string;
let finish: string;

beforeAll(async () => {
  platform = await getPlatformProxy<Env>({ persist: false, remoteBindings: false, envFiles: [] });
  env = {
    DB: platform.env.DB,
    API_LIMIT: platform.env.API_LIMIT,
    BOARD_LIMIT: platform.env.BOARD_LIMIT,
  };
  // Exercise an upgrade from the existing setup-only database.
  await env.DB.prepare(readFileSync('migrations/0001_races.sql', 'utf8')).run();
});

beforeEach(async () => {
  const event = await createRace(env.DB, {
    name: 'Test DH',
    format: 'single',
    phones: 2,
    station: 'start',
    date: '2026-07-12',
    intervalSeconds: 30,
  });
  id = event.race.id;
  organizer = event.organizerCode;
  finish = (await joinRace(env.DB, event.joinCode!))!.token;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete env.KRSNA_API_KEY;
});
afterAll(() => platform.dispose());

const startTime = Date.UTC(2026, 6, 12, 14);
function command(action: Action, at = startTime): Command {
  return { id: crypto.randomUUID(), action, phase: 'single', at };
}
function rider(bib: number): Rider {
  return {
    id: crypto.randomUUID(),
    name: 'Šuma ' + bib,
    club: 'Klub',
    category: 'Junior',
    withdrawn: false,
    bib,
  };
}

function call(path: string, token?: string, data?: Command) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  return worker.fetch(
    new Request('https://test.local/api/races/' + id + '/' + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body: JSON.stringify(data),
    }),
    env,
  );
}
const send = (data: Command, token = organizer) => call('actions', token, data);

it('keeps roles separate, stores each tap once, and only sends changed boards', async () => {
  const entry = rider(1);
  const add = command({ type: 'add', riders: [entry] });
  expect((await call('actions', undefined, add)).status).toBe(403);
  expect((await send(add, finish)).status).toBe(403);
  expect((await send(add)).status).toBe(200);
  expect((await send(command({ type: 'arm' }), finish)).status).toBe(403);
  expect((await send(command({ type: 'arm' }))).status).toBe(200);
  const start = command({ type: 'start', riderId: entry.id });
  expect((await send(start)).status).toBe(200);
  const tap = command({ type: 'finish', runId: start.id }, startTime + 3500);
  expect((await send(tap, finish)).status).toBe(200);
  const ack = await (await send(tap, finish)).json();
  expect(ack.board.revision).toBe(4);
  expect(ack.board.runs).toHaveLength(1);
  expect(ack.board.runs[0].finish).toBe(startTime + 3500);
  const same = await (await call('board?since=4')).json();
  expect(same.board).toBeUndefined();
  expect(same.receivedAt).toBeLessThanOrEqual(same.serverTime);
  const revert = command({ type: 'undoFinish', runId: start.id, finishId: tap.id });
  expect((await send(revert, finish)).status).toBe(200);
  expect((await send({ ...revert, id: crypto.randomUUID() }, finish)).status).toBe(409);
  const publicView = await (await call('board')).json();
  expect(publicView.board.runs[0]).toMatchObject({
    status: 'racing',
    start: startTime,
    finish: null,
  });
  const serialized = JSON.stringify(publicView);
  expect(serialized).not.toContain(organizer);
  expect(serialized).not.toContain(finish);
});

it('preserves simultaneous crossings and cascades event deletion', async () => {
  const taps = [command({ type: 'finish' }), command({ type: 'finish' }, startTime + 100)];
  const replies = await Promise.all(taps.map((tap) => send(tap, finish)));
  expect(replies.map((r) => r.status)).toEqual([200, 200]);
  const { board } = await (await call('board')).json();
  expect(board.unassigned).toHaveLength(2);
  expect(board.revision).toBe(2);
  await env.DB.prepare('DELETE FROM races WHERE id = ?').bind(id).run();
  for (const table of ['race_boards', 'race_actions']) {
    expect(
      await env.DB.prepare('SELECT revision FROM ' + table + ' WHERE race_id = ?')
        .bind(id)
        .first(),
    ).toBeNull();
  }
});

it('imports 100 riders at once and remembers categories independently of event history', async () => {
  const entries = Array.from({ length: 100 }, (_, i) => rider(i + 1));
  expect((await send(command({ type: 'add', riders: entries }))).status).toBe(200);
  const saved = entries[0];
  const edit = command({ type: 'edit', rider: { ...saved, category: 'E-Bike' } });
  expect((await send(edit)).status).toBe(200);
  expect((await call('directory', finish)).status).toBe(403);
  const profiles = await (await call('directory', organizer)).json();
  expect(profiles.riders).toHaveLength(100);
  expect(profiles.riders).toContainEqual({
    name: saved.name,
    club: saved.club,
    category: 'E-Bike',
  });
  expect(profiles.league).toBe('unconfigured');
});

it('merges approved league fields and tolerates a league outage', async () => {
  env.KRSNA_API_KEY = ' test-secret\n';
  const fetchLeague = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        riders: [
          { name: 'Ana', club: 'DH', category: 'Ebike', email: 'private' },
          { name: 'Ivo' },
          { name: ' ' },
          { name: 'Ana', club: 'DH', category: 'E-BIKE' },
        ],
      }),
    )
    .mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch', fetchLeague);
  const response = await (await call('directory', organizer)).json();
  expect(response.league).toBe('connected');
  expect(response.riders).toContainEqual({ name: 'Ana', club: 'DH', category: 'E-Bike' });
  expect(response.riders).toContainEqual({ name: 'Ivo', club: '', category: null });
  expect(JSON.stringify(response)).not.toContain('private');
  expect(fetchLeague.mock.calls[0][1].headers['x-api-key']).toBe('test-secret');
  expect((await (await call('directory', organizer)).json()).league).toBe('unavailable');
});

it.each([
  [302, 'unavailable'],
  [401, 'denied'],
  [403, 'denied'],
  [503, 'unavailable'],
] as const)('keeps saved riders when the league returns HTTP %i', async (status, expected) => {
  const saved = { ...rider(1), name: 'Local rider' };
  await send(command({ type: 'add', riders: [saved] }));
  env.KRSNA_API_KEY = 'test-secret';
  const lookup = vi
    .fn()
    .mockResolvedValue(
      new Response('private response', { status, headers: { Location: 'https://other.example/' } }),
    );
  vi.stubGlobal('fetch', lookup);

  const directory = await (await call('directory', organizer)).json();
  expect(lookup).toHaveBeenCalledExactlyOnceWith(
    'https://krsna-liga.com/api/riders',
    expect.objectContaining({ redirect: 'manual' }),
  );
  expect(directory.league).toBe(expected);
  expect(directory.riders).toContainEqual({
    name: saved.name,
    club: saved.club,
    category: saved.category,
  });
  expect(JSON.stringify(directory)).not.toMatch(/test-secret|private response/);
});
