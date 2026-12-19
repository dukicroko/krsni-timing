import { useState } from 'react';
import { ArrowLeftRight, Play, Volume2, VolumeX } from 'lucide-react';
import type { Board, Dispatch } from '../board/types';
import { waitingRiders } from '../board/engine';
import { RiderName, RiderPicker, TapButton, riderLabel } from './controls';
import { countdown, nextStartTarget, useCountdown } from './countdown';
import { useTimingText } from './language';

type Props = {
  board: Board;
  interval: number;
  now: () => number;
  dispatch: Dispatch;
  coolingDown: boolean;
  solo: boolean;
  soloActive: boolean;
};

export function Start({ board, interval, now, dispatch, coolingDown, solo, soloActive }: Props) {
  const t = useTimingText();
  const [selected, setSelected] = useState('');
  const [choosing, setChoosing] = useState(false);
  const waiting = waitingRiders(board);
  const rider = waiting.find((item) => item.id === selected) ?? waiting[0];
  const ready = board.armedAt !== null;
  const target = rider && !soloActive ? nextStartTarget(board, interval, solo) : null;
  const sound = useCountdown(target, now);

  if (soloActive) return null;
  if (!board.riders.length) {
    return (
      <div className="panel text-center">
        <p>{t.noRiders}</p>
        <p className="muted">{t.addRiders}</p>
      </div>
    );
  }
  if (!rider) return <p className="panel text-center muted">{t.noWaiting}</p>;
  const attempt =
    board.phase === 'training'
      ? 1 + board.runs.filter((run) => run.phase === board.phase && run.riderId === rider.id).length
      : undefined;

  function start(at: number) {
    sound.play();
    if (!ready) {
      dispatch({ type: 'arm' }, at);
    } else if (dispatch({ type: 'start', riderId: rider.id }, at)) {
      setSelected('');
    }
  }

  function dns() {
    if (
      window.confirm(t.dnsConfirm + '\n' + riderLabel(rider)) &&
      dispatch({ type: 'dns', riderId: rider.id })
    ) {
      setSelected('');
    }
  }

  const label = ready ? t.start : t.arm[board.phase];
  return (
    <section className="panel timing-start">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{t.next}</span>
        <button
          className="timing-icon"
          onClick={sound.toggle}
          aria-label={sound.muted ? t.enable : t.mute}
        >
          {sound.muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
      <h2>
        <RiderName rider={rider} run={attempt} />
      </h2>
      <p className="muted">{rider.category}</p>
      <div className="timing-clock">{countdown(ready ? sound.seconds : interval)}</div>
      <p className="muted mb-4">{!ready ? t.interval : sound.seconds < 0 ? t.overtime : t.until}</p>
      <TapButton
        key={(ready ? 'start-' : 'arm-') + rider.id}
        label={label}
        className="primary timing-tap"
        now={now}
        onTap={start}
        disabled={coolingDown}
      >
        <Play fill="currentColor" /> {label}
      </TapButton>
      <div className="mt-3 flex gap-3">
        <button
          className="secondary flex-1"
          onClick={() => setChoosing(true)}
          disabled={waiting.length === 1}
        >
          <ArrowLeftRight size={18} />
          {t.change}
        </button>
        {ready && (
          <button className="secondary" onClick={dns}>
            DNS
          </button>
        )}
      </div>
      {choosing && (
        <RiderPicker
          title={t.change}
          riders={waiting}
          close={() => setChoosing(false)}
          choose={(person) => {
            setSelected(person.id);
            setChoosing(false);
          }}
        />
      )}
    </section>
  );
}
