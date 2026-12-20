import { elapsedMs } from '../board/engine';
import type { Board, Category, Phase, Rider, Run } from '../board/types';

export type Standing = {
  rider: Rider;
  attempts: Run[];
  status: Run['status'] | 'waiting' | 'withdrawn' | 'noTime';
  best: number | null;
  rank: number | null;
  gap: number | null;
};

function summarize(rider: Rider, attempts: Run[], board: Board, phase: Phase): Standing {
  let best: number | null = null;
  for (const run of attempts) {
    const time = elapsedMs(run);
    if (time !== null && (best === null || time < best)) best = time;
  }
  const closed = board.locked || phase !== board.phase;
  const last = attempts.at(-1);
  let status: Standing['status'] = last?.status ?? (closed ? 'noTime' : 'waiting');
  if (best !== null && status !== 'racing') status = 'finished';
  if (rider.withdrawn && phase === board.phase) status = 'withdrawn';
  return { rider, attempts, best, status, rank: null, gap: null };
}

export function standings(board: Board, phase: Phase, category?: Category): Standing[] {
  const runs = new Map<string, Run[]>();
  for (const run of board.runs) {
    if (run.phase !== phase) continue;
    const attempts = runs.get(run.riderId) ?? [];
    attempts.push(run);
    runs.set(run.riderId, attempts);
  }

  const rows = board.riders
    .filter((rider) => !category || rider.category === category)
    .map((rider) => summarize(rider, runs.get(rider.id) ?? [], board, phase));

  // Keep old times visible after withdrawal, without ranking the rider in the active phase.
  const score = (row: Standing) => (row.status === 'withdrawn' ? Infinity : (row.best ?? Infinity));
  rows.sort((a, b) => (score(a) === score(b) ? 0 : score(a) - score(b)));

  // Compare exact milliseconds. Equal times share a rank, e.g. 1, 1, 3.
  for (const [index, row] of rows.entries()) {
    const time = score(row);
    if (!Number.isFinite(time)) break;
    const previous = rows[index - 1];
    row.rank = previous?.best === time ? previous.rank : index + 1;
    row.gap = time - score(rows[0]);
  }
  return rows;
}
