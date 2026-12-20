import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initialBoard } from '../board/engine';
import type { Board, Command } from '../board/types';
import type { Race } from '../race';
import { BoardStore } from './storage';
import { boardSession, forgetBoard, loadRace } from './useBoard';

const race: Race = {
  id: 'test-event',
  name: 'Training',
  date: '2026-09-10',
  format: 'training',
  phones: 2,
  station: 'start',
  intervalSeconds: 30,
};

class Storage {
  getItem(key: string) {
    return Reflect.get(this, key) ?? null;
  }
  setItem(key: string, value: string) {
    Reflect.set(this, key, value);
  }
  removeItem(key: string) {
    Reflect.deleteProperty(this, key);
  }
}

const request = vi.fn<typeof fetch>();
const connection = { onLine: true };
const tick = () => vi.advanceTimersByTimeAsync(10);

function reply(board: Board, status = 200) {
  return Response.json({ board, race, serverTime: Date.now() }, { status });
}

function connect(online: boolean) {
  connection.onLine = online;
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval }),
  );
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('navigator', connection);
  vi.stubGlobal('localStorage', new Storage());
  vi.stubGlobal('fetch', request.mockReset());
  connect(true);
});

afterEach(() => {
  forgetBoard(race.id);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('recovers rapid offline finishes after reopening the event and keeps roles separate', async () => {
  const first = boardSession(race, 'finish-station');
  request.mockResolvedValueOnce(reply(initialBoard(race)));
  const stop = first.subscribe(() => {});
  await tick();
  connect(false);
  expect(first.read().dispatch({ type: 'finish' }, 1000)).toBe(true);
  expect(first.read().dispatch({ type: 'finish' }, 1010)).toBe(true);
  stop();

  const cached = await loadRace(race.id);
  const viewer = boardSession(cached).read();
  expect(viewer.pending).toBe(0);
  expect(viewer.otherPending).toBe(2);
  expect(viewer.dispatch({ type: 'finish' })).toBe(false);
  const second = boardSession(cached, 'finish-station');
  const unsubscribe = second.subscribe(() => {});
  expect(second.read().board.unassigned).toEqual(first.read().board.unassigned);
  expect(second.read().pending).toBe(2);

  const board = initialBoard(race);
  request.mockImplementation(async (_, init) => {
    const command: Command = JSON.parse(String(init?.body));
    board.unassigned.push({ id: command.id, at: command.at });
    board.revision++;
    return reply(board);
  });
  connect(true);
  await tick();
  expect(second.read().pending).toBe(0);
  expect(second.read().board.unassigned.map((x) => x.at)).toEqual([1000, 1010]);
  expect(new BoardStore(race.id, 'finish-station').pending).toHaveLength(0);
  unsubscribe();
});

it('retries the same command after unmounting mid-request and ignores the stale reply', async () => {
  new BoardStore(race.id).cache({ race, board: initialBoard(race) });
  const session = boardSession(race, 'finish-station');
  const stop = session.subscribe(() => {});
  let respond!: (response: Response) => void;
  request.mockReturnValueOnce(
    new Promise((resolve) => {
      respond = resolve;
    }),
  );
  session.read().dispatch({ type: 'finish' });
  await tick();
  const tap = session.read().board.unassigned[0];
  stop();
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);

  const resumed = boardSession(race, 'finish-station');
  const committed = { ...initialBoard(race), revision: 1, unassigned: [tap] };
  request.mockResolvedValueOnce(reply(committed));
  const unsubscribe = resumed.subscribe(() => {});
  await tick();
  respond(reply(initialBoard(race), 409));
  await tick();
  expect(request.mock.calls[0][1]?.body).toBe(request.mock.calls[1][1]?.body);
  expect(resumed.read().board).toEqual(committed);
  expect(resumed.read().pending).toBe(0);
  expect(new BoardStore(race.id, 'finish-station').conflicts).toHaveLength(0);
  unsubscribe();
});

it('keeps rejected taps for explicit review and never retries a conflict automatically', async () => {
  new BoardStore(race.id).cache({ race, board: initialBoard(race) });
  const session = boardSession(race, 'finish-station');
  const stop = session.subscribe(() => {});
  const locked = { ...initialBoard(race), revision: 1, locked: true };
  request.mockResolvedValueOnce(reply(locked, 409));
  session.read().dispatch({ type: 'finish' }, 1500);
  await tick();
  const conflict = session.read().conflicts[0];
  expect(conflict.at).toBe(1500);
  expect(session.read().board).toEqual(locked);
  expect(session.read().pending).toBe(0);
  expect(request).toHaveBeenCalledTimes(1);
  stop();

  const resumed = boardSession(race, 'finish-station');
  expect(resumed.read().conflicts).toEqual([conflict]);
  resumed.read().discard(conflict.id);
  expect(new BoardStore(race.id, 'finish-station').conflicts).toHaveLength(0);
});

it('retries a transient failure with its original timestamp, even if the reply was lost', async () => {
  new BoardStore(race.id).cache({ race, board: initialBoard(race) });
  const session = boardSession(race, 'finish-station');
  const stop = session.subscribe(() => {});
  session.read().dispatch({ type: 'finish' }, 1900);
  const tap = session.read().board.unassigned[0];
  request.mockRejectedValueOnce(new Error('Network interrupted'));
  await tick();
  expect(session.read().status).toBe('offline');
  expect(session.read().pending).toBe(1);

  const committed = { ...initialBoard(race), revision: 1, unassigned: [tap] };
  request.mockResolvedValueOnce(reply(committed));
  await vi.advanceTimersByTimeAsync(2000);
  expect(request.mock.calls[0][1]?.body).toBe(request.mock.calls[1][1]?.body);
  expect(session.read().board.unassigned).toEqual([tap]);
  expect(session.read().pending).toBe(0);
  stop();
});

it('pauses idle polling while hidden and refreshes the event when visible again', async () => {
  const session = boardSession(race, 'start-station');
  const stop = session.subscribe(() => {});
  request.mockResolvedValueOnce(reply(initialBoard(race)));
  await tick();
  Object.assign(document, { hidden: true });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(request).toHaveBeenCalledTimes(1);

  const edit = { ...race, intervalSeconds: 60 };
  request.mockResolvedValueOnce(Response.json({ race: edit, serverTime: Date.now() }));
  Object.assign(document, { hidden: false });
  document.dispatchEvent(new Event('visibilitychange'));
  await tick();
  expect(session.read().latestRace).toEqual(edit);
  connect(false);
  expect(await loadRace(race.id)).toEqual(edit);
  stop();
});

it('continues in memory and warns if the browser blocks storage', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage disabled');
  });
  const session = boardSession(race, 'finish-station');
  request.mockResolvedValueOnce(reply(initialBoard(race)));
  const stop = session.subscribe(() => {});
  await tick();
  connect(false);
  session.read().dispatch({ type: 'finish' });
  expect(session.read().storageError).toBe(true);
  stop();
  expect(boardSession(await loadRace(race.id), 'finish-station').read().pending).toBe(1);
});
