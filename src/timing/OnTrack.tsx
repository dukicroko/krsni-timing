import { useEffect, useState } from 'react';
import { Ellipsis, Flag, Undo2 } from 'lucide-react';
import { elapsed } from '../board/format';
import type { Dispatch, Rider, Run } from '../board/types';
import type { Station } from '../race';
import { RiderName, TapButton, TimingDialog, UpNext, clockTime, riderLabel } from './controls';
import { useTimingText } from './language';

type Props = {
  station: Station;
  riders: Map<string, Rider>;
  runs: Run[];
  nextRider?: Rider;
  dispatch: Dispatch;
  now: () => number;
};

function TimeOnTrack({ start, now }: { start: number; now: () => number }) {
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setTime(now()), 100);
    return () => window.clearInterval(timer);
  }, [now]);
  return elapsed(time - start);
}

export function OnTrack({ station, riders, runs, nextRider, dispatch, now }: Props) {
  const t = useTimingText();
  const [selected, setSelected] = useState<string>();
  const current = runs.find((run) => run.id === selected);
  const last = runs.at(-1);

  function undo(run: Run) {
    const rider = riders.get(run.riderId)!;
    if (window.confirm(t.undoConfirm + '\n' + riderLabel(rider) + ' · ' + clockTime(run.start!))) {
      dispatch({ type: 'undoStart', runId: run.id });
      setSelected(undefined);
    }
  }

  function dnf(run: Run) {
    const rider = riders.get(run.riderId)!;
    if (window.confirm(t.dnfConfirm + '\n' + riderLabel(rider))) {
      dispatch({ type: 'dnf', runId: run.id });
      setSelected(undefined);
    }
  }

  if (station === 'solo') {
    if (!last) return null;
    const rider = riders.get(last.riderId)!;
    const training = last.phase === 'training';
    return (
      <section className="panel timing-start" key={last.id}>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <UpNext rider={nextRider} />
          <span className="eyebrow shrink-0">{t.track}</span>
        </div>
        <h2>
          <RiderName rider={rider} run={training ? last.number : undefined} />
        </h2>
        <p className="muted">
          {training && `#${rider.bib} · `}
          {rider.category}
        </p>
        <div className="timing-clock solo-elapsed">
          <TimeOnTrack start={last.start!} now={now} />
        </div>
        <p className="muted mb-4">
          {t.start} · {clockTime(last.start!)}
        </p>
        <TapButton
          label={t.finish + ' ' + riderLabel(rider)}
          className="primary timing-tap"
          now={now}
          onTap={(at) => dispatch({ type: 'finish', runId: last.id }, at)}
        >
          <Flag fill="currentColor" /> {t.finish}
        </TapButton>
        <div className="mt-3 flex gap-3">
          <button className="secondary flex-1" onClick={() => undo(last)}>
            <Undo2 size={16} /> {t.undoStart}
          </button>
          <button className="secondary" onClick={() => dnf(last)}>
            DNF
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="grid gap-3">
      <h2>
        {t.track} <span className="text-gold">{runs.length}</span>
      </h2>
      {runs.map((run) => {
        const rider = riders.get(run.riderId)!;
        const label = riderLabel(rider);
        const info = (
          <span className="grid min-w-0 text-left">
            <RiderName rider={rider} run={run.phase === 'training' ? run.number : undefined} />
            <span className="font-mono text-lg text-gold">
              <TimeOnTrack start={run.start!} now={now} />
            </span>
          </span>
        );
        return (
          <div className="timing-card" key={run.id}>
            {station === 'start' ? (
              <div className="timing-info">{info}</div>
            ) : (
              <TapButton
                label={t.finish + ' ' + label}
                className="timing-info timing-line"
                now={now}
                onTap={(at) => dispatch({ type: 'finish', runId: run.id }, at)}
              >
                {info}
                <strong>{t.finish}</strong>
              </TapButton>
            )}
            <button
              className="timing-icon"
              aria-label={t.options + ' · ' + label}
              onClick={() => setSelected(run.id)}
            >
              <Ellipsis />
            </button>
          </div>
        );
      })}
      {station !== 'finish' && last && (
        <div className="flex items-center justify-between gap-2">
          <span className="muted min-w-0 wrap-anywhere">
            {riderLabel(riders.get(last.riderId)!)} · {clockTime(last.start!)}
          </span>
          <button className="secondary shrink-0" onClick={() => undo(last)}>
            <Undo2 size={16} /> {t.undoStart}
          </button>
        </div>
      )}
      {current && (
        <TimingDialog
          title={riderLabel(riders.get(current.riderId)!)}
          close={() => setSelected(undefined)}
        >
          <div className="grid gap-2">
            {station !== 'finish' && (
              <button className="secondary" onClick={() => undo(current)}>
                {t.undoStart}
              </button>
            )}
            <button className="danger" onClick={() => dnf(current)}>
              {t.markDnf}
            </button>
          </div>
        </TimingDialog>
      )}
    </section>
  );
}
