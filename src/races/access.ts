import { useEffect, useState } from 'react';
import type { Organizer, StationSession } from '../api';

// Keep access available for this visit even if browser storage is disabled.
function sessions<T>(role: string) {
  const current = new Map<string, T>();

  function remember(id: string, access: T): boolean {
    try {
      localStorage.setItem(role + ':' + id, JSON.stringify(access));
      current.delete(id);
      return true;
    } catch {
      current.set(id, access);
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
  forget: forgetStation,
  get: getStation,
} = sessions<StationSession>('station');

export function useStation(id: string) {
  const [session, setSession] = useState(() => getStation(id));
  useEffect(() => {
    // An invite can open in another tab while this one still shows Settings.
    const refresh = () => setSession(getStation(id));
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === 'station:' + id) refresh();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', refresh);
    };
  }, [id]);
  return session;
}
