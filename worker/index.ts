import type { D1Database, RateLimit } from '@cloudflare/workers-types';
import { isRaceDetails, isRaceSetup } from '../src/race';
import { allowed, commitCommand, isCommand, readBoard, roleFor } from './board';
import { directory } from './directory';
import { ensureRaceDayTables } from './schema';
import {
  createRace,
  deleteRace,
  editRace,
  getRace,
  joinRace,
  listRaces,
  rotatePin,
  unlockRace,
} from './races';

export interface Env {
  DB: D1Database;
  API_LIMIT: RateLimit;
  BOARD_LIMIT?: RateLimit;
  ADMIN_TOKEN?: string;
  KRSNA_API_KEY?: string;
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function error(status: number, message: string) {
  return json({ error: message }, status);
}

async function readJson(request: Request, limit = 4096): Promise<unknown> {
  const format = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (format !== 'application/json' || !request.body) return null;
  let text = '';
  for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
    text += chunk;
    if (text.length > limit) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readCode(body: unknown) {
  if (!body || typeof body !== 'object' || !('code' in body)) return null;
  return typeof body.code === 'string' && /^(?:[0-9]{6}|[A-Z0-9]{8})$/.test(body.code)
    ? body.code
    : null;
}

async function raceDay(request: Request, env: Env, id: string, operation: string) {
  const receivedAt = Date.now();
  const db = env.DB;
  const race = await getRace(db, id);
  if (!race) return error(404, 'not_found');
  await ensureRaceDayTables(db);
  if (operation === 'board' && request.method === 'GET') {
    const since = new URL(request.url).searchParams.get('since');
    return json({
      race,
      board: await readBoard(db, race, since),
      receivedAt,
      serverTime: Date.now(),
    });
  }

  // Timing bursts and offline replays need more headroom than PIN guesses.
  const key = request.headers.get('CF-Connecting-IP') ?? 'local';
  const limit = operation === 'actions' ? (env.BOARD_LIMIT ?? env.API_LIMIT) : env.API_LIMIT;
  if (!(await limit.limit({ key })).success) return error(429, 'busy');
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const role = token && (await roleFor(db, id, token));
  if (!role) return error(403, 'forbidden');

  if (operation === 'directory' && request.method === 'GET') {
    if (role !== 'organizer') return error(403, 'forbidden');
    return json(await directory(db, env.KRSNA_API_KEY));
  }
  if (operation === 'actions' && request.method === 'POST') {
    const command = await readJson(request, 256_000);
    if (!isCommand(command)) return error(400, 'invalid');
    if (!allowed(role, command.action)) return error(403, 'forbidden');
    const { board, status } = await commitCommand(db, race, role, command);
    return json({ board, receivedAt, serverTime: Date.now() }, status);
  }
  return error(405, 'method_not_allowed');
}

async function route(request: Request, env: Env) {
  const db = env.DB;
  const { method } = request;
  const { pathname } = new URL(request.url);
  const match = pathname.match(
    /^\/api\/races\/([a-z0-9-]+)(?:\/(unlock|pin|board|actions|directory))?$/,
  );
  const id = match?.[1];
  const operation = match?.[2];
  if (id && operation && ['board', 'actions', 'directory'].includes(operation)) {
    return raceDay(request, env, id, operation);
  }

  if (method === 'GET') {
    if (pathname === '/api/races') return json(await listRaces(db));
    const race = id && !operation ? await getRace(db, id) : null;
    return race ? json(race) : error(404, 'not_found');
  }

  const key = request.headers.get('CF-Connecting-IP') ?? 'local';
  if (!(await env.API_LIMIT.limit({ key })).success) return error(429, 'busy');
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];

  if (method === 'POST') {
    if (id && operation === 'pin') {
      const pin = token && (await rotatePin(db, id, token));
      return pin ? json(pin) : error(403, 'forbidden');
    }
    const body = await readJson(request);
    if (pathname === '/api/races') {
      if (!isRaceSetup(body)) return error(400, 'invalid');
      return json(await createRace(db, body), 201);
    }
    const code = readCode(body);
    if (!code) return error(400, 'invalid');
    if (pathname === '/api/join') {
      const session = await joinRace(db, code);
      return session ? json(session) : error(403, 'forbidden');
    }
    if (id && operation === 'unlock') {
      const session = await unlockRace(db, id, code);
      return session ? json(session) : error(403, 'forbidden');
    }
  }

  if (!id || operation) return error(404, 'not_found');
  if (!token) return error(403, 'forbidden');
  if (method === 'PATCH') {
    const body = await readJson(request);
    if (!isRaceDetails(body)) return error(400, 'invalid');
    const race = await editRace(db, id, token, body);
    return race ? json(race) : error(403, 'forbidden');
  }
  if (method === 'DELETE') {
    const removed = await deleteRace(db, id, token, env.ADMIN_TOKEN);
    return removed ? new Response(null, { status: 204 }) : error(403, 'forbidden');
  }
  return error(405, 'method_not_allowed');
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await route(request, env);
    } catch {
      return error(503, 'unavailable');
    }
  },
};
