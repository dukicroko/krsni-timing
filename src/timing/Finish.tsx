import { useState } from 'react';
import { Ellipsis, Flag, Trash2 } from 'lucide-react';
import { canReopenRun, elapsedMs, liveRuns } from '../board/engine';
import { elapsed } from '../board/format';
import type { Board, Dispatch, Rider, Run } from '../board/types';
import type { Race, Station } from '../race';
import { RiderName, RiderPicker, TapButton, TimingDialog, clockTime, riderLabel } from './controls';
import { useTimingText } from './language';

type Props = { board: Board; dispatch: Dispatch };
type AssignmentProps = Props & {
  at: number;
  crossingId: string;
  sourceRunId?: string;
  close: () => void;
};

function Assignment({ board, dispatch, at, crossingId, sourceRunId, close }: AssignmentProps) {
  const t = useTimingText();
  const candidates = liveRuns(board).filter((run) => run.start! <= at);
  const riders = new Map(board.riders.map((rider) => [rider.id, rider]));

  function choose(rider: Rider) {
    const run = candidates.find((item) => item.riderId === rider.id)!;
    if (sourceRunId) {
      dispatch({ type: 'reassign', runId: sourceRunId, finishId: crossingId, toRunId: run.id });
    } else {
      dispatch({ type: 'assign', crossingId, runId: run.id });
    }
    close();
  }

  return (
    <RiderPicker
      title={(sourceRunId ? t.reassign : t.assign) + ' · ' + clockTime(at)}
      riders={candidates.map((run) => riders.get(run.riderId)!)}
      choose={choose}
      close={close}
    />
  );
}

type FinishNowProps = { dispatch: Dispatch; now: () => number; runId?: string };

export function FinishNow({ dispatch, now, runId }: FinishNowProps) {
  const t = useTimingText();
  return (
    <div className="timing-sticky">
      <TapButton
        label={t.capture}
        className="primary timing-tap"
        now={now}
        onTap={(at) => dispatch({ type: 'finish', runId }, at)}
      >
        <Flag fill="currentColor" /> {t.capture}
      </TapButton>
    </div>
  );
}

export function Unassigned({ board, dispatch }: Props) {
  const t = useTimingText();
  const [selected, setSelected] = useState<string>();
  const current = board.unassigned.find((item) => item.id === selected);

  function discard(id: string, at: number) {
    if (window.confirm(t.discardConfirm + '\n' + clockTime(at))) {
      dispatch({ type: 'discard', crossingId: id });
    }
  }

  return (
    <section className="grid gap-2">
      <h2>
        {t.unassigned} <span className="text-gold">{board.unassigned.length}</span>
      </h2>
      {board.unassigned.map(({ id, at }) => (
        <div className="flex items-center gap-1" key={id}>
          <button className="secondary flex-1 flex-wrap" onClick={() => setSelected(id)}>
            <span className="font-mono text-gold">{clockTime(at)}</span> {t.assign}
          </button>
          <button
            className="timing-icon"
            onClick={() => discard(id, at)}
            aria-label={t.discard + ' · ' + clockTime(at)}
          >
            <Trash2 size={18} />
          </button>
        </div>
      ))}
      {current && (
        <Assignment
          board={board}
          dispatch={dispatch}
          at={current.at}
          crossingId={current.id}
          close={() => setSelected(undefined)}
        />
      )}
    </section>
  );
}

type RecentProps = Props & { race: Race; station: Station; riders: Map<string, Rider> };

function ResultMenu({
  run,
  rider,
  race,
  board,
  station,
  dispatch,
}: RecentProps & { run: Run; rider: Rider }) {
  const t = useTimingText();
  const [menu, setMenu] = useState<'options' | 'reassign'>();
  const close = () => setMenu(undefined);
  const label = riderLabel(rider);

  if (run.status === 'dns') {
    return (
      station !== 'finish' && (
        <button className="secondary" onClick={() => dispatch({ type: 'undoDns', runId: run.id })}>
          {t.undo} DNS
        </button>
      )
    );
  }
  if (!canReopenRun(race, board, run)) return null;
  if (run.status === 'dnf') {
    return (
      <button className="secondary" onClick={() => dispatch({ type: 'undoDnf', runId: run.id })}>
        {t.undo} DNF
      </button>
    );
  }
  if (station === 'start' || run.finish === null || !run.finishId) return null;
  const { finish, finishId } = run;
  const canReassign = liveRuns(board).some((candidate) => candidate.start! <= finish);
  return (
    <>
      <button
        className="timing-icon"
        aria-label={t.options + ' · ' + label}
        onClick={() => setMenu('options')}
      >
        <Ellipsis />
      </button>
      {menu === 'options' && (
        <TimingDialog title={label} close={close}>
          <div className="grid gap-3">
            <p className="font-mono text-gold">{clockTime(finish)}</p>
            <button
              className="secondary"
              onClick={() => {
                dispatch({ type: 'undoFinish', runId: run.id, finishId });
                close();
              }}
            >
              {t.undoFinish}
            </button>
            {station === 'finish' && (
              <button
                className="secondary"
                disabled={!canReassign}
                onClick={() => setMenu('reassign')}
              >
                {t.reassign}
              </button>
            )}
          </div>
        </TimingDialog>
      )}
      {menu === 'reassign' && (
        <Assignment
          board={board}
          dispatch={dispatch}
          at={finish}
          crossingId={finishId}
          sourceRunId={run.id}
          close={close}
        />
      )}
    </>
  );
}

export function Recent(props: RecentProps) {
  const { board, station, riders } = props;
  const t = useTimingText();
  const [all, setAll] = useState(false);
  const runs = board.runs.filter(
    (run) =>
      run.phase === board.phase &&
      run.status !== 'racing' &&
      !(station === 'start' && run.status === 'finished') &&
      !(station === 'finish' && run.status === 'dns'),
  );
  runs.reverse().sort((a, b) => (b.finish ?? b.start ?? 0) - (a.finish ?? a.start ?? 0));
  if (!runs.length) return null;

  return (
    <section>
      <h2>{station === 'start' ? 'DNS / DNF' : t.recent}</h2>
      {(all ? runs : runs.slice(0, 6)).map((run) => {
        const rider = riders.get(run.riderId)!;
        const duration = elapsedMs(run);
        return (
          <div key={run.id} className="timing-result">
            <RiderName rider={rider} run={run.phase === 'training' ? run.number : undefined} />
            <span className="font-mono">
              {duration === null ? run.status.toUpperCase() : elapsed(duration)}
            </span>
            <ResultMenu {...props} run={run} rider={rider} />
          </div>
        );
      })}
      {!all && runs.length > 6 && (
        <button className="secondary w-full" onClick={() => setAll(true)}>
          {t.showAll}
        </button>
      )}
    </section>
  );
}
