import type { Race, RaceDetails, RaceSetup, Station } from './race';

export type Organizer = {
  organizerCode: string;
  joinCode: string | null;
  ownerToken?: string;
};

type CreatedRace = Organizer & { race: Race; ownerToken: string };
export type StationSession = { station: Station; token: string };

export class ApiError extends Error {
  constructor(public status: number) {
    super('Race request failed');
  }
}

export function errorKey(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'wrongCode';
    if (error.status === 404) return 'notFound';
    if (error.status === 429) return 'busy';
  }
  return 'failed';
}

async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  token?: string,
): Promise<T> {
  const headers = new Headers();
  if (body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch('/api' + path, { method, headers, body: JSON.stringify(body) });
  if (!response.ok) throw new ApiError(response.status);
  return response.status === 204 ? (undefined as T) : response.json();
}

export const api = {
  list: () => request<Race[]>('/races'),
  get: (id: string) => request<Race>('/races/' + encodeURIComponent(id)),
  create: (setup: RaceSetup) => request<CreatedRace>('/races', 'POST', setup),
  join: (code: string) => request<StationSession & { race: Race }>('/join', 'POST', { code }),
  rotatePin: (id: string, code: string) =>
    request<{ joinCode: string }>('/races/' + id + '/pin', 'POST', undefined, code),
  unlock: (id: string, code: string) =>
    request<{ race: Race; joinCode: string | null }>('/races/' + id + '/unlock', 'POST', { code }),
  edit: (id: string, data: RaceDetails, code: string) =>
    request<Race>('/races/' + id, 'PATCH', data, code),
  remove: (id: string, token: string) => request<void>('/races/' + id, 'DELETE', undefined, token),
};
