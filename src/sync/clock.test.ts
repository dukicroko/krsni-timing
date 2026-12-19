import { afterEach, expect, it, vi } from 'vitest';
import { StationClock } from './clock';

afterEach(() => vi.restoreAllMocks());

it('excludes server work and keeps the quickest clock sample', () => {
  const ticks = vi.spyOn(performance, 'now').mockReturnValue(0);
  const wall = vi.spyOn(Date, 'now').mockReturnValue(10_000);
  const clock = new StationClock();
  expect(clock.uncertain).toBe(true);

  // The phone is 3 seconds behind. Both network trips took 10ms, D1 took 100ms.
  ticks.mockReturnValue(120);
  wall.mockReturnValue(10_120);
  clock.measure(13_110, 0, 13_010);
  expect(clock.now()).toBe(13_120);
  expect(clock.uncertain).toBe(false);

  ticks.mockReturnValue(900);
  wall.mockReturnValue(10_900);
  clock.measure(13_400, 120);
  expect(clock.now()).toBe(13_900);
});

it('flags stale calibration and wall-clock jumps without changing elapsed time mid-run', () => {
  const ticks = vi.spyOn(performance, 'now').mockReturnValue(0);
  const wall = vi.spyOn(Date, 'now').mockReturnValue(10_000);
  const clock = new StationClock();
  clock.measure(12_000, 0);
  ticks.mockReturnValue(2000);
  wall.mockReturnValue(80_000);
  expect(clock.uncertain).toBe(true);
  expect(clock.now()).toBe(14_000);
  clock.measure(14_000, 2000);
  expect(clock.uncertain).toBe(false);

  ticks.mockReturnValue(1_002_000);
  wall.mockReturnValue(1_080_000);
  expect(clock.uncertain).toBe(true);
});
