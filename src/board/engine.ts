import type { Race } from '../race';
import { updateRiders } from './riderRules';
import { finalsOrder, liveRuns, waitingRiders } from './startList';
import type { Board, Command, Run } from './types';

export { elapsedMs, liveRuns, waitingRiders } from './startList';

export function initialBoard(race: Race): Board {
  return {
    revision: 0,
    phase: race.format,
    armedAt: null,
    locked: false,
    riders: [],
    runs: [],
    unassigned: [],
  };
}

function expectRun(board: Board, id: string, status: Run['status']) {
  const run = board.runs.find((run) => run.id === id);
  if (!run || run.phase !== board.phase || run.status !== status) {
    throw new Error('Run missing or changed');
  }
  return run;
}

function replaceRun(board: Board, changed: Run): Board {
  return { ...board, runs: board.runs.map((run) => (run.id === changed.id ? changed : run)) };
}

function beginAttempt(race: Race, board: Board, command: Command, riderId: string): Board {
  const start = command.action.type === 'start' ? command.at : null;
  if (board.armedAt === null) throw new Error('Countdown not started');
  if (!waitingRiders(board).some((rider) => rider.id === riderId)) {
    throw new Error('Rider not waiting');
  }
  if (start !== null && race.phones === 1 && liveRuns(board).length) {
    throw new Error('Only one rider at a time on one phone');
  }

  const last = board.runs.findLast(
    (previous) => previous.riderId === riderId && previous.phase === board.phase,
  );
  // A delayed tap must not overlap a previous run. For a solo loop that
  // includes every rider, even when the previous rider already finished.
  const previous =
    race.phones === 1 && start !== null
      ? board.runs.findLast((run) => run.phase === board.phase && run.start !== null)
      : last;
  if (command.at < (previous?.finish ?? previous?.dnfAt ?? previous?.start ?? board.armedAt)) {
    throw new Error('Attempt precedes the previous run or countdown');
  }
  const run: Run = {
    id: command.id,
    phase: board.phase,
    riderId,
    number: (last?.number ?? 0) + 1,
    status: start === null ? 'dns' : 'racing',
    start,
    finish: null,
    finishId: null,
  };
  return { ...board, runs: [...board.runs, run] };
}

export function canReopenRun(race: Race, board: Board, run: Run) {
  if (board.locked || run.phase !== board.phase) return false;
  if (run.status !== 'finished' && run.status !== 'dnf') return false;
  if (board.riders.find((rider) => rider.id === run.riderId)?.withdrawn) return false;

  // An undo must never leave a rider on two runs or overlap riders on a solo loop.
  const last = board.runs.findLast(
    (other) =>
      other.phase === board.phase &&
      (other.riderId === run.riderId || (race.phones === 1 && other.start !== null)),
  );
  return last?.id === run.id;
}

function reopenRun(race: Race, board: Board, run: Run) {
  if (!canReopenRun(race, board, run)) throw new Error('Cannot reopen run');
  return replaceRun(board, {
    ...run,
    status: 'racing',
    finishId: null,
    finish: null,
    dnfAt: undefined,
  });
}

function finishRun(board: Board, runId: string, crossing: { id: string; at: number }) {
  const run = expectRun(board, runId, 'racing');
  if (run.start === null || crossing.at < run.start) throw new Error('Finish precedes start');
  return replaceRun(board, {
    ...run,
    status: 'finished',
    finish: crossing.at,
    finishId: crossing.id,
  });
}

// Shared by the phone's immediate preview and the Worker. Only the server advances revision.
export function applyCommand(race: Race, board: Board, command: Command): Board {
  const { action, phase, id, at } = command;
  if (phase !== board.phase) throw new Error('Race phase changed');
  if (typeof id !== 'string' || !id || !Number.isSafeInteger(at) || at < 0 || !action) {
    throw new Error('Invalid tap');
  }
  if (
    board.runs.some((run) => run.id === id || run.finishId === id) ||
    board.unassigned.some((crossing) => crossing.id === id)
  ) {
    throw new Error('Duplicate tap');
  }
  if (action.type === 'reopen') {
    if (!board.locked) throw new Error('Already open');
    return { ...board, locked: false };
  }
  if (board.locked) throw new Error('Event locked');

  switch (action.type) {
    case 'add':
    case 'edit':
    case 'remove':
    case 'withdraw':
    case 'restore':
    case 'reorder': {
      const riders = updateRiders(board, action);
      return {
        ...board,
        riders: phase === 'final' ? finalsOrder(riders, board.runs) : riders,
      };
    }

    case 'arm':
      if (board.armedAt !== null || !waitingRiders(board).length) {
        throw new Error('Cannot start countdown');
      }
      return { ...board, armedAt: at };

    case 'lock':
    case 'finals':
      if (liveRuns(board).length || board.unassigned.length) {
        throw new Error('Resolve outstanding runs and finishes first');
      }
      if (action.type === 'lock') return { ...board, locked: true };
      if (phase !== 'qualification' || board.armedAt === null) {
        throw new Error('Qualification not started');
      }
      return {
        ...board,
        phase: 'final',
        armedAt: null,
        riders: finalsOrder(board.riders, board.runs),
      };

    case 'start':
    case 'dns':
      return beginAttempt(race, board, command, action.riderId);

    case 'undoStart':
    case 'undoDns': {
      const run = expectRun(board, action.runId, action.type === 'undoStart' ? 'racing' : 'dns');
      return { ...board, runs: board.runs.filter((attempt) => attempt !== run) };
    }

    case 'dnf': {
      const run = expectRun(board, action.runId, 'racing');
      if (run.start === null || at < run.start) throw new Error('DNF precedes start');
      return replaceRun(board, { ...run, status: 'dnf', dnfAt: at });
    }

    case 'undoDnf':
      return reopenRun(race, board, expectRun(board, action.runId, 'dnf'));

    case 'finish':
      if (action.runId !== undefined) return finishRun(board, action.runId, { id, at });
      // Start may be offline, even before its countdown has reached the other phone.
      return { ...board, unassigned: [...board.unassigned, { id, at }] };

    case 'discard':
    case 'assign': {
      const crossing = board.unassigned.find((item) => item.id === action.crossingId);
      if (!crossing) throw new Error('Crossing no longer available');
      const remaining = board.unassigned.filter((item) => item !== crossing);
      const next = { ...board, unassigned: remaining };
      return action.type === 'discard' ? next : finishRun(next, action.runId, crossing);
    }

    case 'undoFinish':
    case 'reassign': {
      const run = expectRun(board, action.runId, 'finished');
      if (!run.finishId || run.finishId !== action.finishId || run.finish === null) {
        throw new Error('Finish changed');
      }
      const next = reopenRun(race, board, run);
      if (action.type === 'undoFinish') return next;
      if (action.toRunId === action.runId) throw new Error('Choose a different rider');
      return finishRun(next, action.toRunId, { id: run.finishId, at: run.finish });
    }

    default:
      throw new Error('Unknown race command');
  }
}
