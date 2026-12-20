import type { Board, Rider, Run } from './types';

export function elapsedMs(run: Run): number | null {
  if (run.start === null || run.finish === null) return null;
  return run.finish - run.start;
}

export function liveRuns(board: Board) {
  return board.runs
    .filter((run) => run.phase === board.phase && run.status === 'racing')
    .sort((a, b) => Number(a.start) - Number(b.start));
}

export function waitingRiders(board: Board) {
  const last = new Map<string, Run>();
  for (const run of board.runs) {
    if (run.phase === board.phase) last.set(run.riderId, run);
  }

  const waiting = board.riders.filter((rider) => {
    if (rider.withdrawn) return false;
    const run = last.get(rider.id);
    if (!run) return true;
    return board.phase === 'training' && (run.status === 'finished' || run.status === 'dnf');
  });
  if (board.phase !== 'training') return waiting;

  // First attempts keep their start-list order. Rejoin by the actual finish or
  // DNF time, even when an offline tap reaches the other station late.
  function queuedAt({ id }: Rider) {
    const run = last.get(id);
    return run?.finish ?? run?.dnfAt ?? -1;
  }
  return waiting.sort((a, b) => queuedAt(a) - queuedAt(b));
}

export function finalsOrder(riders: Rider[], runs: Run[]) {
  const times = new Map<string, number>();
  for (const run of runs) {
    const time = elapsedMs(run);
    if (run.phase === 'qualification' && time !== null) times.set(run.riderId, time);
  }
  // Unqualified riders start first, then slowest to fastest across all categories.
  // Stable sorting preserves the original start order among ties.
  const timeFor = (rider: Rider) => times.get(rider.id) ?? Number.MAX_SAFE_INTEGER;
  return [...riders].sort((a, b) => timeFor(b) - timeFor(a));
}
