import type { Organizer } from '../api';

// Only the browser that created the race gets the deletion token.
// Keep the codes available for this visit even if storage is disabled.
const current = new Map<string, Organizer>();

export function rememberOrganizer(id: string, access: Organizer): boolean {
  current.set(id, access);
  try {
    localStorage.setItem('organizer:' + id, JSON.stringify(access));
    return true;
  } catch {
    return false;
  }
}

export function getOrganizer(id: string): Organizer | null {
  try {
    return current.get(id) ?? JSON.parse(localStorage.getItem('organizer:' + id) ?? 'null');
  } catch {
    return null;
  }
}

export function forgetOrganizer(id: string) {
  current.delete(id);
  try {
    localStorage.removeItem('organizer:' + id);
  } catch {
    // Deletion on the server has already invalidated these codes.
  }
}
