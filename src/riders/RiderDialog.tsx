import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ListPlus, Plus, UserRoundPlus, X } from 'lucide-react';
import { normalizedText, riderKey } from '../board/riderRules';
import type { Board, Category, Dispatch, Profile, Rider } from '../board/types';
import { useLabels } from './labels';
import { PasteRiders } from './PasteRiders';
import { CategoryButtons, RiderEditor } from './RiderEditor';
import { makeRiders } from './roster';

const byName = new Intl.Collator('hr');

type Directory = {
  riders: Profile[];
  league: 'connected' | 'denied' | 'unavailable' | 'unconfigured';
};
type Props = {
  raceId: string;
  token: string;
  board: Board;
  dispatch: Dispatch;
  rider?: Rider;
  onClose: () => void;
};

export function RiderDialog({ raceId, token, board, dispatch, rider, onClose }: Props) {
  const t = useLabels();
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<'directory' | 'manual' | 'paste' | 'edit'>(
    rider ? 'edit' : 'directory',
  );
  const [directory, setDirectory] = useState<Directory | null>();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>();
  const [limit, setLimit] = useState(50);
  const [failed, setFailed] = useState(false);
  const full = board.riders.length >= 500;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (rider) return;
    const controller = new AbortController();
    fetch('/api/races/' + raceId + '/directory', {
      headers: { Authorization: 'Bearer ' + token },
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then(setDirectory)
      .catch(() => {
        if (!controller.signal.aborted) setDirectory(null);
      });
    return () => controller.abort();
  }, [raceId, token, rider]);

  useEffect(() => {
    if (selected) dialog.current?.querySelector('fieldset')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  function back() {
    if (view === 'directory' || view === 'edit') onClose();
    else setView('directory');
  }

  function add(profile: Profile, category: Category) {
    const riders = makeRiders([{ ...profile, category }], board.riders);
    const accepted = dispatch({ type: 'add', riders });
    setFailed(!accepted);
    if (accepted) setSelected(undefined);
  }

  const enrolled = new Set(board.riders.map(riderKey));
  const profiles = new Map(directory?.riders.map((profile) => [riderKey(profile), profile]));
  for (const entry of board.riders) profiles.set(riderKey(entry), entry);
  const search = normalizedText(query);
  const matches = [...profiles.values()]
    .filter(({ name, club }) => normalizedText(name + ' ' + club).includes(search))
    .sort((a, b) => byName.compare(a.name, b.name));
  const titles = { directory: t.add, manual: t.newRider, paste: t.paste, edit: t.edit };

  return (
    <dialog
      ref={dialog}
      className="rider-dialog"
      aria-label={titles[view]}
      onCancel={(event) => {
        event.preventDefault();
        back();
      }}
    >
      <header className="flex items-center justify-between gap-2">
        <h2>{titles[view]}</h2>
        {view === 'directory' ? (
          <button className="primary shrink-0" onClick={back}>
            {t.done} · {board.riders.length}
          </button>
        ) : (
          <button className="rider-icon" aria-label={rider ? t.cancel : t.back} onClick={back}>
            {rider ? <X /> : <ArrowLeft />}
          </button>
        )}
      </header>
      {view === 'directory' && (
        <div className="grid gap-3">
          <input
            type="search"
            value={query}
            placeholder={t.find}
            aria-label={t.find}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(undefined);
              setLimit(50);
            }}
          />
          {failed && <p role="alert">{t.changed}</p>}
          {directory === undefined && <p className="muted">{t.loading}</p>}
          {directory?.league === 'connected' && <p className="eyebrow">Kršna Liga</p>}
          {directory?.league === 'denied' && <p className="muted">{t.leagueDenied}</p>}
          {directory?.league === 'unavailable' && <p className="muted">{t.leagueDown}</p>}
          {directory === null && <p className="muted">{t.directoryError}</p>}
          {full && <p role="alert">{t.limit}</p>}
          {directory && matches.length === 0 && (
            <p className="muted">{query ? t.noMatch : t.empty}</p>
          )}
          <ul className="rider-rows max-h-[45dvh] overflow-y-auto">
            {matches.slice(0, limit).map((profile) => {
              const key = riderKey(profile);
              const added = enrolled.has(key);
              const choosing = selected === key && !added;
              return (
                <li key={key}>
                  <button
                    className="rider-pick"
                    aria-label={(added ? t.added : t.addOne) + ' ' + profile.name}
                    disabled={added || full}
                    onClick={() =>
                      profile.category
                        ? add(profile, profile.category)
                        : setSelected(choosing ? undefined : key)
                    }
                  >
                    <span className="min-w-0 wrap-anywhere">
                      <strong>{profile.name}</strong>
                      <span className="muted block">
                        {[profile.club, profile.category].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {added ? <Check /> : <Plus className="text-gold" />}
                  </button>
                  {choosing && (
                    <fieldset className="pb-3">
                      <legend className="mb-2">{t.choose}</legend>
                      <CategoryButtons choose={(category) => add(profile, category)} />
                    </fieldset>
                  )}
                </li>
              );
            })}
            {matches.length > limit && (
              <li>
                <button className="secondary w-full" onClick={() => setLimit(limit + 50)}>
                  {t.more}
                </button>
              </li>
            )}
          </ul>
          <button className="secondary" disabled={full} onClick={() => setView('manual')}>
            <UserRoundPlus size={19} />
            {t.newRider}
          </button>
          <button className="secondary" disabled={full} onClick={() => setView('paste')}>
            <ListPlus size={19} />
            {t.paste}
          </button>
        </div>
      )}
      {view === 'paste' ? (
        <PasteRiders
          riders={board.riders}
          directory={directory?.riders ?? []}
          dispatch={dispatch}
          onClose={back}
        />
      ) : (
        view !== 'directory' && (
          <RiderEditor
            board={board}
            rider={rider}
            dispatch={dispatch}
            defaultName={query}
            onClose={() => {
              setQuery('');
              back();
            }}
          />
        )
      )}
    </dialog>
  );
}
