import { useMemo, useSyncExternalStore } from 'react';
import type { Race } from '../race';
import type { Board, Command, Dispatch } from '../board/types';
import { applyCommand, initialBoard } from '../board/engine';
import { BoardStore } from './storage';
import { StationClock } from './clock';

export { forgetBoard, loadRace } from './storage';

type Status = 'connecting' | 'online' | 'offline' | 'denied' | 'missing' | 'busy';
type Reply = { board?: Board; race?: Race; serverTime: number; receivedAt?: number };

// Keep one in-flight request per screen. If a tap arrives during a poll, it
// remains visible and queued while we merge the incoming server snapshot.
export function boardSession(race: Race, token?: string) {
  const store = new BoardStore(race.id, token);
  const clock = new StationClock(store.snapshot?.calibration);
  const base = '/api/races/' + encodeURIComponent(race.id);
  let confirmed = store.snapshot?.board ?? initialBoard(race);
  let ready = Boolean(store.snapshot);
  let status: Status = navigator.onLine ? 'connecting' : 'offline';
  let board = replay();
  let listener: (() => void) | undefined;
  let active: AbortController | undefined;
  let timer: number | undefined;
  let backoff = 0;

  function replay() {
    let visible = confirmed;
    for (const command of store.pending) {
      try {
        visible = applyCommand(race, visible, command);
      } catch {
        // A previous response may have been lost. Only the server can decide
        // whether this is an already recorded tap or a genuine conflict.
      }
    }
    return visible;
  }

  const dispatch: Dispatch = (action, at = clock.now()) => {
    if (!token || !ready || status === 'missing' || status === 'denied') return false;
    const command: Command = { id: crypto.randomUUID(), at, phase: board.phase, action };
    try {
      board = applyCommand(race, board, command);
    } catch {
      return false;
    }
    store.enqueue(command);
    publish();
    if (!backoff) schedule(0);
    return true;
  };

  function retry(id?: string) {
    if (id) {
      const index = store.conflicts.findIndex((command) => command.id === id);
      if (index < 0) return;
      store.enqueue(store.conflicts.splice(index, 1)[0]);
      board = replay();
      publish();
    }
    backoff = 0;
    schedule(0);
  }

  function discard(id: string) {
    const index = store.conflicts.findIndex((command) => command.id === id);
    if (index < 0) return;
    store.conflicts.splice(index, 1);
    store.remove(id);
    publish();
  }

  function view() {
    return {
      board,
      latestRace: race,
      ready,
      status,
      dispatch,
      now: clock.now,
      retry,
      discard,
      clockWarning: clock.uncertain,
      storageError: store.storageError,
      pending: store.pending.length,
      otherPending: store.otherPending,
      conflicts: [...store.conflicts],
    };
  }
  let snapshot = view();

  function publish() {
    snapshot = view();
    listener?.();
  }

  function receive(reply: Reply, sent: number, posted?: Command, conflict = false) {
    if (!Number.isFinite(reply.serverTime) || (posted && !reply.board)) {
      throw new Error('Incomplete sync response');
    }
    const previous = clock.calibration;
    clock.measure(reply.serverTime, sent, reply.receivedAt);
    const changed = reply.board && reply.board.revision > confirmed.revision;
    if (changed) confirmed = reply.board!;
    if (reply.race) race = reply.race;
    const cachedRace = store.snapshot?.race;
    if (
      !ready ||
      changed ||
      previous !== clock.calibration ||
      race.name !== cachedRace?.name ||
      race.intervalSeconds !== cachedRace?.intervalSeconds
    ) {
      store.cache({ race, board: confirmed, calibration: clock.calibration });
    }
    if (posted) {
      store.pending.shift();
      if (conflict) store.enqueue(posted, true);
      else store.remove(posted.id);
    }
    if (posted || changed) board = replay();
    ready = true;
    status = 'online';
  }

  function schedule(delay: number) {
    if (!listener || active) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(sync, delay);
  }

  function stop() {
    window.clearTimeout(timer);
    active?.abort();
    active = undefined;
  }

  async function sync() {
    if (document.hidden && !store.pending.length) return;
    if (!navigator.onLine) return;
    const controller = new AbortController();
    active = controller;
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    const sent = performance.now();
    const command = store.pending[0];
    try {
      const url = command ? base + '/actions' : base + '/board?since=' + confirmed.revision;
      const response = await fetch(url, {
        signal: controller.signal,
        cache: 'no-store',
        ...(command && {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify(command),
        }),
      });
      if (active !== controller) return;
      if (response.status === 403) status = 'denied';
      else if (response.status === 404) status = 'missing';
      else if (response.ok || response.status === 409) {
        const reply: Reply = await response.json();
        if (active === controller) receive(reply, sent, command, response.status === 409);
      } else if (command && [400, 413].includes(response.status)) {
        store.pending.shift();
        store.enqueue(command, true);
        board = replay();
        status = 'online';
      } else status = 'busy';
    } catch {
      if (active === controller) status = 'offline';
    } finally {
      window.clearTimeout(timeout);
    }
    if (active !== controller) return;
    active = undefined;
    publish();
    if (status === 'denied' || status === 'missing') return;
    backoff = status === 'online' ? 0 : Math.min(backoff * 2 || 2000, 30_000);
    const poll = !token || board.locked ? 30_000 : board.armedAt ? 2000 : 4000;
    schedule(backoff || (store.pending.length ? 0 : poll));
  }

  function subscribe(notify: () => void) {
    listener = notify;
    function refresh() {
      if (!navigator.onLine) {
        stop();
        if (status !== 'denied' && status !== 'missing') status = 'offline';
        publish();
      } else {
        schedule(0);
      }
    }
    // Clock errors must also surface when there is no connection to poll.
    const checkClock = window.setInterval(() => {
      if (snapshot.clockWarning !== clock.uncertain) publish();
    }, 5000);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    document.addEventListener('visibilitychange', refresh);
    refresh();
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      document.removeEventListener('visibilitychange', refresh);
      listener = undefined;
      window.clearInterval(checkClock);
      stop();
    };
  }

  return { subscribe, read: () => snapshot };
}

export function useBoard(race: Race, token?: string) {
  const session = useMemo(() => boardSession(race, token), [race, token]);
  return useSyncExternalStore(session.subscribe, session.read);
}
