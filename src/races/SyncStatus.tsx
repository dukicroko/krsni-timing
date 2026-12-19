import { Link } from 'react-router';
import { RefreshCw, WifiOff } from 'lucide-react';
import type { Action } from '../board/types';
import { useLabels } from '../riders/labels';
import type { useBoard } from '../sync/useBoard';
import { useTimingText } from '../timing/language';
import { useLanguage } from '../i18n/language';
import { useRaceText } from './labels';

type Sync = ReturnType<typeof useBoard>;

export function SyncStatus({ sync }: { sync: Sync }) {
  const t = useRaceText();
  const { pending, status, conflicts } = sync;
  const text = conflicts.length ? t.check : pending ? pending + ' ' + t.pending : t[status];
  if (status === 'denied')
    return (
      <Link className="text-gold" to="/join" state={{ fromEvent: true }}>
        {t.denied}
      </Link>
    );
  return (
    <button
      className="sync-status"
      data-ready={status === 'online' && !pending && !conflicts.length}
      onClick={() => sync.retry()}
      title={t.retry}
    >
      {status === 'offline' ? <WifiOff size={16} /> : <span className="sync-dot" />}
      {status === 'offline' && pending ? t.offline + ' · ' : ''}
      {text}
      <RefreshCw size={14} />
    </button>
  );
}

export function SyncWarnings({ sync }: { sync: Sync }) {
  const t = useRaceText();
  const { t: common } = useLanguage();
  const timing = useTimingText();
  const riders = useLabels();
  const labels: Record<Action['type'], string> = {
    add: riders.add,
    edit: riders.edit,
    remove: riders.remove,
    withdraw: riders.withdraw,
    restore: riders.restore,
    reorder: riders.move,
    arm: timing.arm[sync.board.phase],
    finals: t.prepare,
    lock: t.lock,
    reopen: t.reopen,
    start: timing.start,
    dns: 'DNS',
    dnf: 'DNF',
    undoStart: timing.undoStart,
    undoDns: timing.undo + ' DNS',
    undoDnf: timing.undo + ' DNF',
    finish: timing.finish,
    assign: timing.assign,
    reassign: timing.reassign,
    undoFinish: timing.undoFinish,
    discard: timing.discard,
  };
  return (
    <>
      {sync.storageError && <p role="alert">{t.noStorage}</p>}
      {sync.otherPending > 0 && <p className="text-gold">{t.other}</p>}
      {sync.clockWarning && sync.ready && <p className="text-gold">{t.clock}</p>}
      {sync.conflicts.map(({ at, id, action, phase }) => (
        <div key={id} role="alert" className="panel grid gap-2">
          <strong>
            {t[phase]} · {labels[action.type]} · {new Date(at).toLocaleTimeString()}
          </strong>
          <p>{t.conflict}</p>
          {action.type === 'finish' &&
            action.runId &&
            phase === sync.board.phase &&
            !sync.board.locked && (
              <button
                className="primary"
                onClick={() => {
                  if (sync.dispatch({ type: 'finish' }, at)) sync.discard(id);
                }}
              >
                {t.recover}
              </button>
            )}
          <div className="grid grid-cols-2 gap-3">
            <button className="secondary" onClick={() => sync.retry(id)}>
              {common.retry}
            </button>
            <button
              className="secondary"
              onClick={() => {
                if (window.confirm(t.confirmDiscard)) sync.discard(id);
              }}
            >
              {t.discard}
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
