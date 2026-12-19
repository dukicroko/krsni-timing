import { describe, expect, it } from 'vitest';
import type { Race } from '../race';
import { applyCommand, elapsedMs, initialBoard, liveRuns, waitingRiders } from './engine';
import type { Action, Rider } from './types';

function rider(bib: number, category: Rider['category'] = 'Senior'): Rider {
  return {
    id: crypto.randomUUID(),
    bib,
    name: 'Rider ' + bib,
    club: '',
    category,
    withdrawn: false,
  };
}

const ana = rider(12);
const ivan = rider(27, 'Junior');
const nina = rider(40, 'E-Bike');

function raceDay(format: Race['format'], phones: 1 | 2 = 2, riders = [ana, ivan, nina]) {
  const race: Race = {
    id: crypto.randomUUID(),
    name: 'Mosor',
    date: '2026-07-14',
    station: phones === 1 ? 'solo' : 'start',
    phones,
    format,
    intervalSeconds: 60,
  };
  let board = { ...initialBoard(race), riders };
  let now = 0;
  return {
    get board() {
      return board;
    },
    tap(action: Action, at = now + 1, phase = board.phase) {
      const id = crypto.randomUUID();
      board = applyCommand(race, board, { id, action, at, phase });
      now = at;
      return id;
    },
  };
}

describe('manual starts', () => {
  it('arming is not a start and the interval never gates an early or late tap', () => {
    const day = raceDay('single');
    expect(() => day.tap({ type: 'start', riderId: ana.id })).toThrow();
    day.tap({ type: 'arm' }, 1000);
    expect(day.board.runs).toEqual([]);
    expect(() => day.tap({ type: 'arm' })).toThrow();
    const runId = day.tap({ type: 'start', riderId: ivan.id }, 43_000);
    expect(() => day.tap({ type: 'start', riderId: ivan.id })).toThrow();
    day.tap({ type: 'start', riderId: ana.id }, 114_000);
    expect(liveRuns(day.board).map((run) => run.start)).toEqual([43_000, 114_000]);
    day.tap({ type: 'undoStart', runId });
    expect(waitingRiders(day.board)).toEqual([ivan, nina]);
    expect(day.board.revision).toBe(0);
  });

  it('one phone cannot start or restore overlapping runs, even on delayed delivery', () => {
    const day = raceDay('single', 1);
    day.tap({ type: 'arm' });
    const runId = day.tap({ type: 'start', riderId: ana.id }, 100);
    const startIvan = { type: 'start', riderId: ivan.id } as const;
    expect(() => day.tap(startIvan, 150)).toThrow();
    const finishId = day.tap({ type: 'finish', runId }, 200);
    expect(() => day.tap(startIvan, 150)).toThrow();
    day.tap(startIvan, 201);
    expect(() => day.tap({ type: 'undoFinish', runId, finishId })).toThrow();
  });
});

describe('finish corrections', () => {
  it('an overtake correction moves the exact crossing, never either start', () => {
    const day = raceDay('single');
    day.tap({ type: 'arm' }, 0);
    const first = day.tap({ type: 'start', riderId: ana.id }, 0);
    const second = day.tap({ type: 'start', riderId: ivan.id }, 60_000);
    const finishId = day.tap({ type: 'finish', runId: first }, 255_230);
    const before = day.board;
    day.tap({ type: 'reassign', runId: first, finishId, toRunId: second });
    expect(before.runs[0].finish).toBe(255_230);
    expect(day.board.runs[0]).toMatchObject({ status: 'racing', start: 0, finish: null });
    expect(day.board.runs[1]).toMatchObject({ finishId, start: 60_000, finish: 255_230 });
    expect(elapsedMs(day.board.runs[1])).toBe(195_230);
    day.tap({ type: 'undoFinish', runId: second, finishId });
    expect(liveRuns(day.board).map((run) => run.start)).toEqual([0, 60_000]);
    expect(day.board.runs[1].finish).toBeNull();
    day.tap({ type: 'finish', runId: second });
    expect(() => day.tap({ type: 'undoFinish', runId: second, finishId })).toThrow();
    expect(() => day.tap({ type: 'undoStart', runId: second })).toThrow();
  });

  it('preserves rapid crossings recorded while Start was offline until assigned or discarded', () => {
    const day = raceDay('single');
    const first = day.tap({ type: 'finish' }, 301_021);
    const second = day.tap({ type: 'finish' }, 301_058);
    expect(() => day.tap({ type: 'lock' })).toThrow();
    day.tap({ type: 'arm' }, 1000);
    const runId = day.tap({ type: 'start', riderId: ana.id }, 40_000);
    day.tap({ type: 'assign', crossingId: second, runId }, 350_000);
    expect(day.board.runs[0]).toMatchObject({ finish: 301_058, finishId: second });
    expect(day.board.unassigned).toEqual([{ id: first, at: 301_021 }]);
    expect(() => day.tap({ type: 'discard', crossingId: second })).toThrow();
    day.tap({ type: 'discard', crossingId: first });
    day.tap({ type: 'lock' });
    expect(() => day.tap({ type: 'finish' })).toThrow();
    day.tap({ type: 'reopen' });
    expect(day.board.locked).toBe(false);
  });

  it('rejects impossible times without losing the crossing or changing the board', () => {
    const day = raceDay('single');
    day.tap({ type: 'arm' }, 10);
    const crossingId = day.tap({ type: 'finish' }, 90);
    const runId = day.tap({ type: 'start', riderId: ana.id }, 100);
    const before = day.board;
    expect(() => day.tap({ type: 'assign', crossingId, runId })).toThrow();
    expect(() => day.tap({ type: 'finish', runId }, 99)).toThrow();
    expect(() => day.tap({ type: 'dnf', runId }, 99)).toThrow();
    expect(() => day.tap({ type: 'lock' })).toThrow();
    expect(day.board).toBe(before);
  });
});

it('qualifiers start slowest first across all categories, after everyone with no time', () => {
  const noTime = rider(42);
  const dns = rider(44);
  const dnf = rider(45);
  const day = raceDay('qualification', 2, [ana, noTime, ivan, dns, nina, dnf]);
  day.tap({ type: 'arm' });
  const a = day.tap({ type: 'start', riderId: ana.id }, 100);
  const b = day.tap({ type: 'start', riderId: ivan.id }, 110);
  const c = day.tap({ type: 'start', riderId: nina.id }, 120);
  day.tap({ type: 'dns', riderId: dns.id });
  const d = day.tap({ type: 'start', riderId: dnf.id });
  day.tap({ type: 'dnf', runId: d });
  expect(() => day.tap({ type: 'finals' })).toThrow();
  day.tap({ type: 'finish', runId: a }, 220);
  day.tap({ type: 'finish', runId: c }, 260);
  day.tap({ type: 'finish', runId: b }, 300);
  day.tap({ type: 'finals' });
  expect(waitingRiders(day.board)).toEqual([noTime, dns, dnf, ivan, nina, ana]);
  expect(day.board.armedAt).toBeNull();
  expect(() => day.tap({ type: 'undoDnf', runId: d })).toThrow();
  expect(() => day.tap({ type: 'finish' }, 200, 'qualification')).toThrow();
  day.tap({ type: 'arm' });
  day.tap({ type: 'start', riderId: dns.id });
  expect(liveRuns(day.board)[0]).toMatchObject({ phase: 'final', number: 1 });
});

it('training uses an independent run counter and requeues riders by finish or DNF time', () => {
  const day = raceDay('training');
  day.tap({ type: 'arm' });
  const first = day.tap({ type: 'start', riderId: ana.id });
  const second = day.tap({ type: 'start', riderId: ivan.id });
  day.tap({ type: 'finish', runId: second }, 20);
  day.tap({ type: 'dnf', runId: first }, 30);
  expect(waitingRiders(day.board)).toEqual([nina, ivan, ana]);
  expect(() => day.tap({ type: 'start', riderId: ana.id }, 25)).toThrow();
  day.tap({ type: 'undoDnf', runId: first });
  const finishId = day.tap({ type: 'finish', runId: first });
  day.tap({ type: 'start', riderId: ana.id });
  expect(liveRuns(day.board)[0].number).toBe(2);
  expect(() => day.tap({ type: 'undoFinish', runId: first, finishId })).toThrow();
  const skipped = day.tap({ type: 'dns', riderId: nina.id });
  expect(waitingRiders(day.board)).toEqual([ivan]);
  day.tap({ type: 'undoDns', runId: skipped });
  expect(waitingRiders(day.board)).toEqual([nina, ivan]);
});

describe('rider management', () => {
  it('accepts a large list and changes order independently of bib numbers', () => {
    const day = raceDay('single', 2, []);
    const riders = Array.from({ length: 100 }, (_, i) => rider(i + 1));
    day.tap({ type: 'add', riders });
    const reverse = [...riders].reverse();
    day.tap({ type: 'reorder', riderIds: reverse.map((item) => item.id) });
    expect(waitingRiders(day.board)).toEqual(reverse);
    day.tap({ type: 'edit', rider: { ...riders[0], bib: 101, category: 'Junior' } });
    expect(day.board.riders.at(-1)).toMatchObject({ bib: 101, category: 'Junior' });
    expect(() => day.tap({ type: 'reorder', riderIds: [riders[0].id] })).toThrow();
  });

  it('rejects invalid batches atomically and distinguishes riders by name and club', () => {
    const day = raceDay('training', 2, []);
    const original = { ...ana, name: 'Đuro Šarić', club: 'BK Šibenik' };
    const duplicate = { ...ivan, name: 'duro   saric', club: 'bk sibenik' };
    for (const invalid of [
      duplicate,
      { ...ivan, id: ana.id },
      { ...ivan, bib: ana.bib },
      { ...ivan, bib: 0 },
      { ...ivan, bib: 1.5 },
      { ...ivan, category: null },
      { ...ivan, category: 'Unknown' },
      { ...ivan, withdrawn: true },
      { ...ivan, name: ' ' },
      { ...ivan, club: 'x'.repeat(81) },
      { ...ivan, extra: 'unexpected field' },
    ]) {
      const action = { type: 'add', riders: [original, invalid] } as Action;
      expect(() => day.tap(action)).toThrow();
      expect(day.board.riders).toEqual([]);
    }
    day.tap({ type: 'add', riders: [original, { ...duplicate, club: 'BK Split' }] });
    expect(day.board.riders).toHaveLength(2);
  });

  it('preserves recorded attempts on withdrawal and prevents dropping an active rider', () => {
    const day = raceDay('training');
    day.tap({ type: 'remove', riderId: nina.id });
    day.tap({ type: 'arm' });
    const runId = day.tap({ type: 'start', riderId: ana.id });
    const withdraw = { type: 'withdraw', riderId: ana.id } as const;
    expect(() => day.tap(withdraw)).toThrow();
    const finishId = day.tap({ type: 'finish', runId });
    expect(() => day.tap({ type: 'remove', riderId: ana.id })).toThrow();
    day.tap(withdraw);
    expect(waitingRiders(day.board)).toEqual([ivan]);
    expect(day.board.runs[0].finishId).toBe(finishId);
    expect(() => day.tap({ type: 'undoFinish', runId, finishId })).toThrow();
    day.tap({ type: 'restore', riderId: ana.id });
    expect(waitingRiders(day.board)).toEqual([ivan, ana]);
  });
});
