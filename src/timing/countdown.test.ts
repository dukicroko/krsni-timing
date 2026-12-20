import { expect, it } from 'vitest';
import type { Board, Run } from '../board/types';
import { countdownCue, nextStartTarget } from './countdown';

it('plays the five short beeps from the recording and the long beep at zero', () => {
  for (let seconds = 5; seconds > 0; seconds--) {
    expect(countdownCue(seconds * 1000)).toEqual({
      seconds,
      delay: 0,
      offset: 5 - seconds + 0.31,
      duration: 0.34,
    });
  }
  expect(countdownCue(0)).toEqual({ seconds: 0, delay: 0, offset: 5.31, duration: 0.54 });
});

it('schedules the next beep just ahead and skips stale or out-of-range cues', () => {
  expect(countdownCue(1050)).toMatchObject({ seconds: 1, delay: 0.05, offset: 4.31 });
  expect(countdownCue(-50)).toMatchObject({ seconds: 0, delay: 0 });
  for (const ms of [10_000, 6_000, 3_500, -300, -1_000]) {
    expect(countdownCue(ms)).toBeNull();
  }
});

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
