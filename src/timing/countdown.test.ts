import { expect, it } from 'vitest';
import type { Board, Run } from '../board/types';
import { nextStartTarget } from './countdown';

const lap: Run = {
  id: 'lap-1',
  riderId: 'ana',
  phase: 'training',
  number: 1,
  status: 'finished',
  start: 5_000,
  finish: 185_000,
  finishId: 'crossing-1',
};

const training: Board = {
  phase: 'training',
  armedAt: 1_000,
  runs: [lap],
  riders: [],
  unassigned: [],
  revision: 1,
  locked: false,
};

it('gives the next solo rider the full interval after a long lap or DNF', () => {
  expect(nextStartTarget(training, 30, true)).toBe(215_000);
  const dnf: Run = { ...lap, status: 'dnf', finish: null, finishId: null, dnfAt: 120_000 };
  expect(nextStartTarget({ ...training, runs: [dnf] }, 45, true)).toBe(165_000);
});

it('counts two-phone intervals from the latest start even after a later finish', () => {
  const next: Run = { ...lap, id: 'lap-2', riderId: 'ivo', start: 65_000, finish: 200_000 };
  expect(nextStartTarget({ ...training, runs: [lap, next] }, 60, false)).toBe(125_000);
});

it('uses the new countdown when finals begin and ignores qualifying runs', () => {
  const qualifying: Run = { ...lap, phase: 'qualification' };
  const finals: Board = { ...training, phase: 'final', runs: [qualifying], armedAt: null };
  expect(nextStartTarget(finals, 60, true)).toBeNull();
  expect(nextStartTarget({ ...finals, armedAt: 200_000 }, 60, true)).toBe(260_000);
});
