import type { D1Database, RateLimit } from '@cloudflare/workers-types';
import { isRaceDetails, isRaceSetup } from '../src/race';
import {
  createRace,
  deleteRace,
  editRace,
  getRace,
  joinRace,
  listRaces,
  unlockRace,
} from './races';

export interface Env {
  DB: D1Database;
  API_LIMIT: RateLimit;
  ADMIN_TOKEN?: string;
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function error(status: number, message: string) {
  return json({ error: message }, status);
}

// A valid setup is a few hundred bytes. Bound chunked requests too.
async function readJson(request: Request): Promise<unknown> {
  const format = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (format !== 'application/json' || !request.body) return null;

  let text = '';
  for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
    text += chunk;
    if (text.length > 4096) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readCode(body: unknown) {
  if (!body || typeof body !== 'object' || !('code' in body)) return null;
  return typeof body.code === 'string' && /^[A-Z0-9]{8}$/.test(body.code) ? body.code : null;
}

async function route(request: Request, env: Env) {
  const db = env.DB;
  const { method } = request;
  const { pathname } = new URL(request.url);
  const match = pathname.match(/^\/api\/races\/([a-z0-9-]+)(\/unlock)?$/);
  const id = match?.[1];
  const unlock = match?.[2];

  if (method === 'GET') {
    if (pathname === '/api/races') return json(await listRaces(db));
    const race = id && !unlock ? await getRace(db, id) : null;
    return race ? json(race) : error(404, 'not_found');
  }

  // Throttle writes and code guesses without limiting readers of the archive.
  const key = request.headers.get('CF-Connecting-IP') ?? 'local';
  if (!(await env.API_LIMIT.limit({ key })).success) return error(429, 'busy');

  if (method === 'POST') {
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
    if (id && unlock) {
      const session = await unlockRace(db, id, code);
      return session ? json(session) : error(403, 'forbidden');
    }
  }

  if (!id || unlock) return error(404, 'not_found');
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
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
      // Database errors can contain private details. Never echo them to a client.
      return error(503, 'unavailable');
    }
  },
};
