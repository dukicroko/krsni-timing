import { useState } from 'react';
import { Flag, Lock, LockOpen, Square } from 'lucide-react';
import { useNavigate } from 'react-router';
import { liveRuns } from '../board/engine';
import type { useBoard } from '../sync/useBoard';
import { useRaceText } from './labels';

type Props = { sync: ReturnType<typeof useBoard>; screen: 'timing' | 'results' };

export function RaceControls({ sync, screen }: Props) {
  const t = useRaceText();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const { board, status, pending, conflicts, otherPending } = sync;
  if (!board.armedAt && !board.locked) return null;
  const step = board.locked ? 'reopen' : board.phase === 'qualification' ? 'finals' : 'lock';
  // The two stations keep timing until the organizer finalizes from Results.
  if (screen === 'timing' && sync.latestRace.phones === 2 && step === 'lock') return null;
  const blocked = liveRuns(board).length || board.unassigned.length;
  // A tap made offline can arrive after another organizer locks the results.
  // Let the organizer reopen first, then retry the original tap.
  const waiting =
    pending || otherPending || (step !== 'reopen' && conflicts.length) || status !== 'online';
  const {
    icon: Icon,
    label,
    confirm,
  } = {
    reopen: { icon: LockOpen, label: t.reopen, confirm: t.confirmReopen },
    finals: { icon: Flag, label: t.prepare, confirm: t.confirmFinals },
    lock:
      screen === 'timing'
        ? { icon: Square, label: t.stop, confirm: t.confirmStop }
        : { icon: Lock, label: t.lock, confirm: t.confirmLock },
  }[step];

  function changeStage() {
    if (!window.confirm(confirm)) return;
    if (!sync.dispatch({ type: step })) return setFailed(true);
    setFailed(false);
    if (step === 'reopen') return;
    const next = step === 'finals' ? 'timing' : 'results';
    if (next !== screen) void navigate('?tab=' + next);
    window.scrollTo(0, 0);
  }

  return (
    <section className="grid gap-2 text-center">
      <button className="secondary" disabled={!!(blocked || waiting)} onClick={changeStage}>
        <Icon size={18} />
        {label}
      </button>
      {!!(blocked || waiting) && <p className="muted">{blocked ? t.resolve : t.syncFirst}</p>}
      {failed && <p role="alert">{t.failed}</p>}
    </section>
  );
}
