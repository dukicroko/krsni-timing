import type { D1Database } from '@cloudflare/workers-types';
import { categories, type Action, type Profile } from '../src/board/types';
import { riderKey } from '../src/board/riderRules';

// One statement for the entire import, in the same transaction as the start list.
export function rememberRiders(db: D1Database, action: Action) {
  const riders =
    action.type === 'add' ? action.riders : action.type === 'edit' ? [action.rider] : [];
  if (!riders.length) return [];
  const profiles = riders.map(({ name, club, category }) => ({
    identity: riderKey({ name, club }),
    name,
    club,
    category,
  }));
  return [
    db
      .prepare(
        `
    INSERT INTO rider_directory (identity, name, club, category)
    SELECT value ->> 'identity', value ->> 'name', value ->> 'club', value ->> 'category'
    FROM json_each(?) WHERE 1
    ON CONFLICT(identity) DO UPDATE SET
      name = excluded.name, club = excluded.club, category = excluded.category
  `,
      )
      .bind(JSON.stringify(profiles)),
  ];
}

function text(value: unknown) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}

function leagueProfiles(data: unknown): Profile[] {
  const rows = Array.isArray(data) ? data : (data as { riders?: unknown } | null)?.riders;
  if (!Array.isArray(rows)) throw new Error('Invalid league response');
  const profiles: Profile[] = [];
  for (const row of rows) {
    const name = text(row?.name);
    if (!name) continue;
    const label = text(row.category).toLowerCase().replace(/[- ]/g, '');
    const category = categories.find((c) => c.toLowerCase().replace('-', '') === label) ?? null;
    profiles.push({ name, club: text(row.club), category });
  }
  return profiles;
}

async function fetchLeague(apiKey?: string) {
  const key = apiKey?.trim();
  if (!key) return { status: 'unconfigured', riders: [] };
  try {
    const response = await fetch('https://krsna-liga.com/api/riders', {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'KrsniTiming/0.2 (rider directory)',
        'x-api-key': key,
      },
      signal: AbortSignal.timeout(12_000),
      // Workers supports manual redirects. Never forward the key to another URL.
      redirect: 'manual',
    });
    if (response.status === 401 || response.status === 403) {
      return { status: 'denied', riders: [] };
    }
    if (!response.ok) return { status: 'unavailable', riders: [] };
    return { status: 'connected', riders: leagueProfiles(await response.json()) };
  } catch {
    return { status: 'unavailable', riders: [] };
  }
}

export async function directory(db: D1Database, apiKey?: string) {
  const profiles = new Map<string, Profile>();
  const { status: league, riders } = await fetchLeague(apiKey);
  for (const profile of riders) profiles.set(riderKey(profile), profile);

  // Local selections remember category corrections without changing past event results.
  const saved = await db.prepare('SELECT name, club, category FROM rider_directory').all<Profile>();
  for (const profile of saved.results) profiles.set(riderKey(profile), profile);
  return { riders: [...profiles.values()], league };
}
