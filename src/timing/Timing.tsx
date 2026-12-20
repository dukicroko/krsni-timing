import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { liveRuns, waitingRiders } from '../board/engine';
import type { Board, Dispatch } from '../board/types';
import type { Race, Station } from '../race';
import { Start } from './Start';
import { FinishNow, Recent, Unassigned } from './Finish';
import { OnTrack } from './OnTrack';
import { clockTime } from './controls';
import { useTimingText } from './language';
import './timing.css';

type Props = {
  race: Race;
  board: Board;
  station: Station;
  dispatch: Dispatch;
  now: () => number;
  children?: ReactNode;
};

export function Timing({ race, board, station, dispatch, now, children }: Props) {
  const t = useTimingText();
  const [coolingDown, setCoolingDown] = useState(false);
  const guard = useRef<number | undefined>(undefined);
  const [notice, setNotice] = useState<{ ok: boolean; message: string }>();
  const live = liveRuns(board);
  const waiting = station === 'finish' ? [] : waitingRiders(board);
  const soloActive = station === 'solo' && live.length > 0;
  const riders = new Map(board.riders.map((rider) => [rider.id, rider]));

  useEffect(() => () => window.clearTimeout(guard.current), []);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(undefined), notice.ok ? 1300 : 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const record: Dispatch = (action, at = now()) => {
    if (action.type === 'start' && guard.current !== undefined) return false;
    let ok = dispatch(action, at);
    // Keep the crossing even if a stale card or clock skew prevents a match.
    const rescued = !ok && action.type === 'finish' && action.runId && station === 'finish';
    if (rescued) ok = dispatch({ type: 'finish' }, at);
    if (!ok) {
      setNotice({ ok: false, message: t.failed });
      return false;
    }
    if (action.type === 'start') {
      setCoolingDown(true);
      guard.current = window.setTimeout(() => {
        guard.current = undefined;
        setCoolingDown(false);
      }, 1000);
    }
    if (action.type === 'finish') {
      const label = rescued ? t.unassigned : t.finish;
      setNotice({ ok: true, message: label + ' · ' + clockTime(at) });
      navigator.vibrate?.(60);
    }
    return true;
  };

  if (board.locked) return <p className="panel text-center muted">{t.locked}</p>;
  return (
    <div className="timing grid gap-4">
      {station !== 'finish' && (
        <Start
          key={board.phase}
          board={board}
          waiting={waiting}
          interval={race.intervalSeconds}
          dispatch={record}
          now={now}
          coolingDown={coolingDown}
          solo={station === 'solo'}
          soloActive={soloActive}
        />
      )}
      {station === 'finish' && (
        <FinishNow dispatch={record} now={now} runId={live.length === 1 ? live[0].id : undefined} />
      )}
      {(station === 'finish' || (station === 'solo' && board.unassigned.length > 0)) && (
        <Unassigned board={board} dispatch={record} />
      )}
      <OnTrack
        station={station}
        riders={riders}
        runs={live}
        nextRider={waiting[0]}
        dispatch={record}
        now={now}
      />
      {children}
      <Recent race={race} board={board} station={station} riders={riders} dispatch={record} />
      {notice && (
        <div role={notice.ok ? 'status' : 'alert'} className="timing-notice">
          {notice.ok && <Check size={18} />} {notice.message}
        </div>
      )}
    </div>
  );
}
