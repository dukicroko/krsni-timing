import { expect, it } from 'vitest';
import { elapsed, gapTime } from '../board/format';
import type { Board, Phase, Rider, Run } from '../board/types';
import { resultsCsv } from './csv';
import { labels } from './labels';
import { standings } from './standings';

const riders: Rider[] = [
  { id: 'a', name: 'Rider A', bib: 1, category: 'Junior', club: '', withdrawn: false },
  { id: 'b', name: 'Rider B', bib: 2, category: 'Senior', club: '', withdrawn: false },
  { id: 'c', name: 'Rider C', bib: 3, category: 'Junior', club: '', withdrawn: false },
];

function board(phase: Phase, runs: Run[]): Board {
  return { phase, runs, riders, revision: 1, armedAt: 0, locked: false, unassigned: [] };
}

function run(
  riderId: string,
  result: number | 'dns' | 'dnf' | 'racing',
  phase: Phase = 'single',
  number = 1,
): Run {
  const id = [riderId, phase, number].join('-');
  const start = number * 300_000;
  return {
    id,
    riderId,
    phase,
    number,
    status: typeof result === 'number' ? 'finished' : result,
    start: result === 'dns' ? null : start,
    finish: typeof result === 'number' ? start + result : null,
    finishId: typeof result === 'number' ? id + '-finish' : null,
  };
}

it('displays hundredths including rollovers and long training sessions', () => {
  expect(elapsed(222_154)).toBe('03:42.15');
  expect(elapsed(59_995)).toBe('01:00.00');
  expect(elapsed(6_000_000)).toBe('100:00.00');
  expect(gapTime(0)).toBe('00:00.00');
  expect(gapTime(1)).toBe('<00:00.01');
});

it('ranks exact ties equally, preserving millisecond differences in the gaps', () => {
  const event = board('single', [run('a', 65_001), run('b', 65_000), run('c', 65_000)]);
  const rows = standings(event, 'single');
  expect(rows.map(({ rider, rank, gap }) => [rider.id, rank, gap])).toEqual([
    ['b', 1, 0],
    ['c', 1, 0],
    ['a', 3, 1],
  ]);
  expect(event.riders.map((r) => r.id)).toEqual(['a', 'b', 'c']);
});

it('recalculates the leader and gaps inside each category', () => {
  const event = board('single', [run('a', 70_000), run('b', 58_000), run('c', 60_000)]);
  expect(standings(event, 'single', 'Junior').map(({ rank, gap }) => [rank, gap])).toEqual([
    [1, 0],
    [2, 10_000],
  ]);
  expect(standings(event, 'single', 'E-Bike')).toEqual([]);
});

it('keeps waiting, on-course, DNS and DNF riders unranked', () => {
  const event = board('single', [run('a', 'dns'), run('b', 'dnf')]);
  const rows = standings(event, 'single');
  expect(rows.map((row) => row.status)).toEqual(['dns', 'dnf', 'waiting']);
  expect(rows.every((row) => row.rank === null && row.gap === null)).toBe(true);
  expect(standings({ ...event, locked: true }, 'single')[2].status).toBe('noTime');
  event.runs.push(run('c', 'racing'));
  expect(standings(event, 'single')[2]).toMatchObject({ status: 'racing', rank: null });
});

it('allows a rider with no qualifying time to win the final', () => {
  const event = board('final', [
    run('a', 59_000, 'qualification'),
    run('b', 'dnf', 'qualification'),
    run('b', 64_000, 'final'),
    run('a', 65_000, 'final'),
  ]);
  expect(standings(event, 'qualification')[0].rider.id).toBe('a');
  expect(standings(event, 'final')[0].rider.id).toBe('b');
});

it('preserves withdrawn times and earlier qualification ranks without awarding the final', () => {
  const event = board('final', [
    run('a', 59_000, 'qualification'),
    run('a', 64_000, 'final'),
    run('b', 65_000, 'final'),
  ]);
  event.riders = [{ ...riders[0], withdrawn: true }, riders[1]];
  expect(standings(event, 'qualification')[0]).toMatchObject({ rank: 1, status: 'finished' });
  const [winner, withdrawn] = standings(event, 'final');
  expect(winner.rider.id).toBe('b');
  expect(withdrawn).toMatchObject({ best: 64_000, rank: null, status: 'withdrawn' });
});

it('uses the best training run and exports every attempt with aligned columns', () => {
  const event = board('training', [
    run('a', 68_000, 'training'),
    run('b', 64_000, 'training'),
    run('a', 60_000, 'training', 2),
    run('a', 'dnf', 'training', 3),
  ]);
  const rows = standings(event, 'training');
  expect(rows[0]).toMatchObject({ best: 60_000, rank: 1, status: 'finished' });
  const lines = resultsCsv(rows, 'training', labels.en).split('\r\n');
  expect(lines[0]).toContain('"Run 1","Run 2","Run 3"');
  expect(lines[1]).toContain('"01:08.00","01:00.00","DNF"');
  expect(lines[2]).toContain('"01:04.00","",""');
  expect(lines.every((line) => line.split(',').length === 11)).toBe(true);
});

it('quotes names, keeps Croatian characters and protects spreadsheet cells from formulas', () => {
  const event = board('single', [run('a', 59_000)]);
  event.riders = [{ ...riders[0], name: 'Šuma, "DH"', club: '=1+2' }];
  const csv = resultsCsv(standings(event, 'single'), 'single', labels.hr);
  expect(csv).toContain('"Mjesto","Broj","Vozač"');
  expect(csv).toContain('"Šuma, ""DH"""');
  expect(csv).toContain(`"'=1+2"`);
});
