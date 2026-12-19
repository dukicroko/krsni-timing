import { useState } from 'react';
import { Pencil, UserRoundPlus } from 'lucide-react';
import type { Race } from '../race';
import { normalizedText } from '../board/riderRules';
import type { Board, Dispatch } from '../board/types';
import { useLabels } from './labels';
import { OrderHandle } from './OrderHandle';
import { RiderDialog } from './RiderDialog';
import './riders.css';

type Props = { race: Race; board: Board; dispatch: Dispatch; token?: string };

export function Riders({ race, board, dispatch, token }: Props) {
  const t = useLabels();
  const [dialog, setDialog] = useState<string>();
  const [query, setQuery] = useState('');
  const [drop, setDrop] = useState<number>();
  const [error, setError] = useState(false);
  const { riders } = board;
  const search = normalizedText(query);
  const visible = riders.filter((rider) =>
    normalizedText('#' + rider.bib + ' ' + rider.name + ' ' + rider.club).includes(search),
  );
  const editor = token && !board.locked;
  const reorder = editor && !search && board.phase !== 'final' && riders.length > 1;

  function move(from: number, to: number) {
    if (!reorder || from === to || to < 0 || to >= riders.length) return;
    const riderIds = riders.map((rider) => rider.id);
    const [id] = riderIds.splice(from, 1);
    riderIds.splice(to, 0, id);
    setError(!dispatch({ type: 'reorder', riderIds }));
  }

  return (
    <section className="grid gap-3" aria-label={t.list}>
      <h2>
        {t.list} · {riders.length}
      </h2>
      {editor && (
        <button className="primary" onClick={() => setDialog('add')}>
          <UserRoundPlus size={20} /> {t.add}
        </button>
      )}
      {!riders.length ? (
        <p className="muted">{editor ? t.noRiders : t.waiting}</p>
      ) : (
        <input
          type="search"
          autoComplete="off"
          aria-label={t.search}
          placeholder={t.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      {reorder && <p className="muted">{t.orderHint}</p>}
      {error && <p role="alert">{t.changed}</p>}
      {search && !visible.length && <p className="muted">{t.noMatch}</p>}
      <ol className="rider-rows">
        {visible.map((rider, index) => (
          <li
            key={rider.id}
            data-rider-index={index}
            className="roster-row"
            data-drop={drop === index}
          >
            {reorder && (
              <OrderHandle
                name={rider.name}
                index={index}
                count={riders.length}
                mark={setDrop}
                move={(to) => move(index, to)}
              />
            )}
            <strong className="rider-number">#{rider.bib}</strong>
            <div className="min-w-0 wrap-anywhere">
              <strong>{rider.name}</strong>
              <p className="muted">{[rider.category, rider.club].filter(Boolean).join(' · ')}</p>
              {rider.withdrawn && <span className="text-gold">{t.withdrawn}</span>}
            </div>
            {editor && (
              <button
                className="rider-icon ml-auto"
                aria-label={t.edit + ' ' + rider.name}
                onClick={() => setDialog(rider.id)}
              >
                <Pencil size={18} />
              </button>
            )}
          </li>
        ))}
      </ol>
      {editor && dialog && (
        <RiderDialog
          raceId={race.id}
          token={token}
          board={board}
          dispatch={dispatch}
          rider={riders.find((rider) => rider.id === dialog)}
          onClose={() => {
            if (dialog === 'add') setQuery('');
            setDialog(undefined);
          }}
        />
      )}
    </section>
  );
}
