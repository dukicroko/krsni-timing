import type { Organizer, StationSession } from '../api';

// Keep access available for this visit even if browser storage is disabled.
function sessions<T>(role: string) {
  const current = new Map<string, T>();

  function remember(id: string, access: T): boolean {
    current.set(id, access);
    try {
      localStorage.setItem(role + ':' + id, JSON.stringify(access));
      return true;
    } catch {
      return false;
    }
  }

  function get(id: string): T | null {
    try {
      return current.get(id) ?? JSON.parse(localStorage.getItem(role + ':' + id) ?? 'null');
    } catch {
      return null;
    }
  }

  function forget(id: string) {
    current.delete(id);
    try {
      localStorage.removeItem(role + ':' + id);
    } catch {
      // Storage is disabled.
    }
  }

  return { remember, get, forget };
}

// Only the browser that created the race gets the deletion token.
export const {
  remember: rememberOrganizer,
  get: getOrganizer,
  forget: forgetOrganizer,
} = sessions<Organizer>('organizer');

export const {
  remember: rememberStation,
  get: getStation,
  forget: forgetStation,
} = sessions<StationSession>('station');
