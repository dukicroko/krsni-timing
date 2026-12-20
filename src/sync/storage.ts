import { api, ApiError } from '../api';
import type { Board, Command } from '../board/types';
import type { Race } from '../race';
import type { Calibration } from './clock';

type Snapshot = { race: Race; board: Board; calibration?: Calibration };
type Entry = { command: Command; order: number; conflict: boolean };
const cacheKey = (id: string) => 'board:' + id;

// If a browser blocks persistent storage, preserve pending taps during navigation
// in this tab. The screen warns that closing or reloading it could lose them.
const temporary = new Map<string, string>();

function read(key: string) {
  return JSON.parse(temporary.get(key) ?? localStorage.getItem(key) ?? 'null');
}

export async function loadRace(id: string): Promise<Race> {
  let cached: Race | undefined;
  try {
    cached = read(cacheKey(id))?.race;
  } catch {
    // The board reports storage failures. Still allow loading via the network.
  }
  if (!cached) return api.get(id);
  if (!navigator.onLine) return cached;

  // A phone can have a connection but no useful service on the mountain.
  let timeout: number | undefined;
  try {
    return await Promise.race([
      api.get(id),
      new Promise<Race>((resolve) => {
        timeout = window.setTimeout(() => resolve(cached), 4000);
      }),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) throw error;
    return cached;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function forgetBoard(id: string) {
  const key = cacheKey(id);
  const belongs = (name: string) => name === key || name.startsWith(key + ':');
  for (const name of temporary.keys()) if (belongs(name)) temporary.delete(name);
  try {
    for (const name of Object.keys(localStorage)) {
      if (belongs(name)) localStorage.removeItem(name);
    }
  } catch {
    // Deletion on the server already invalidates this race.
  }
}

// Every command has a separate durable key. Closing mid-request leaves that
// exact command queued for retry, with its original timestamp and ID.
export class BoardStore {
  snapshot: Snapshot | null;
  readonly pending: Command[] = [];
  readonly conflicts: Command[] = [];
  otherPending = 0;
  storageError = false;
  private readonly prefix: string;
  private order = 0;

  constructor(
    private readonly id: string,
    token?: string,
  ) {
    const role = !token ? 'viewer' : token.length === 8 ? 'organizer' : 'station';
    const key = cacheKey(id);
    this.prefix = key + ':' + role + ':';
    this.snapshot = null;
    const keys = new Set(temporary.keys());
    try {
      for (const name of Object.keys(localStorage)) keys.add(name);
      this.snapshot = read(key);
    } catch {
      this.storageError = true;
      if (temporary.has(key)) this.snapshot = read(key);
    }

    const entries: Entry[] = [];
    for (const name of keys) {
      if (name !== key && !name.startsWith(key + ':')) continue;
      if (temporary.has(name)) this.storageError = true;
      if (name === key) continue;
      if (!name.startsWith(this.prefix)) {
        this.otherPending++;
        continue;
      }
      try {
        const entry: Entry | null = read(name);
        if (entry?.command) entries.push(entry);
      } catch {
        // A corrupted record should not prevent recovery of other taps.
        this.storageError = true;
      }
    }
    for (const entry of entries.sort((a, b) => a.order - b.order)) {
      this.order = entry.order;
      const queue = entry.conflict ? this.conflicts : this.pending;
      queue.push(entry.command);
    }
  }

  private write(key: string, value: Entry | Snapshot) {
    const data = JSON.stringify(value);
    try {
      localStorage.setItem(key, data);
      temporary.delete(key);
    } catch {
      this.storageError = true;
      temporary.set(key, data);
    }
  }

  cache(snapshot: Snapshot) {
    this.write(cacheKey(this.id), snapshot);
    this.snapshot = snapshot;
  }

  enqueue(command: Command, conflict = false) {
    this.write(this.prefix + command.id, { command, conflict, order: ++this.order });
    const queue = conflict ? this.conflicts : this.pending;
    queue.push(command);
  }

  remove(id: string) {
    const key = this.prefix + id;
    temporary.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      this.storageError = true;
    }
  }
}
