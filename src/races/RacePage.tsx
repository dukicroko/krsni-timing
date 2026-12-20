import { useState } from 'react';
import { Link, useLoaderData, useLocation, useNavigate } from 'react-router';
import { ArrowLeftRight, ChevronRight, LockKeyhole, Pencil, Trash2 } from 'lucide-react';
import { api, errorKey } from '../api';
import { Back, HistoryBack } from '../Layout';
import { useLanguage } from '../i18n/language';
import type { Race, RaceDetails, Station } from '../race';
import { Results } from '../results/Results';
import { Riders } from '../riders/Riders';
import { DetailsForm } from '../setup/DetailsForm';
import { forgetBoard, useBoard } from '../sync/useBoard';
import { Timing } from '../timing/Timing';
import {
  forgetOrganizer,
  forgetStation,
  getOrganizer,
  rememberOrganizer,
  useStation,
} from './access';
import { Invitation } from './Invitation';
import { CodeForm } from './Join';
import { useRaceText } from './labels';
import { RaceControls } from './RaceControls';
import { RaceTabs, useRaceTab } from './RaceTabs';
import { SyncStatus, SyncWarnings } from './SyncStatus';
import { useWakeLock } from './useWakeLock';
import './racePage.css';

export function RacePage() {
  const { lang, t } = useLanguage();
  const text = useRaceText();
  const initial = useLoaderData<Race>();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [setup, setSetup] = useState(initial);
  const [access, setAccess] = useState(() => getOrganizer(initial.id));
  const session = useStation(initial.id);
  // Opening the other station's invite in a second tab must not move the
  // organizer away from the station they chose when creating the event.
  const [view, setView] = useState<Station | undefined>(
    access?.ownerToken && !state?.station ? initial.station : undefined,
  );
  const [error, setError] = useState<keyof typeof t>();
  const sync = useBoard(setup, access?.organizerCode ?? session?.token);
  const { board, latestRace: race, dispatch } = sync;
  const station = view ?? session?.station ?? (access ? race.station : undefined);
  const tab = useRaceTab(!!station);
  const timing = tab === 'timing' && station;
  const editing = tab === 'event' && state?.editing;
  const unsynced = !!(sync.pending || sync.conflicts.length || sync.otherPending);
  useWakeLock(!!timing && !board.locked);

  const date = new Date(race.date).toLocaleDateString(lang === 'hr' ? 'hr' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  });

  function showEditor(open: boolean) {
    // When Settings was opened from a tab, keep the editor in that same history
    // entry. Both the phone's Back action and the arrow return to the original tab.
    void navigate('?tab=event', {
      replace: !open || !!state?.fromTab,
      state: { editing: open, fromTab: state?.fromTab },
    });
    window.scrollTo(0, 0);
  }

  async function unlock(organizerCode: string) {
    const { race: latest, joinCode } = await api.unlock(race.id, organizerCode);
    setSetup(latest);
    const organizer = { organizerCode, joinCode };
    setAccess(organizer);
    if (!rememberOrganizer(race.id, organizer)) setError('limitedStorage');
  }

  async function edit(details: RaceDetails) {
    if (!access) return;
    setSetup(await api.edit(race.id, details, access.organizerCode));
    showEditor(false);
  }

  async function remove() {
    if (!access?.ownerToken || unsynced || !window.confirm(t.confirm)) return;
    try {
      await api.remove(race.id, access.ownerToken);
      forgetBoard(race.id);
      forgetStation(race.id);
      forgetOrganizer(race.id);
      await navigate('/races', { replace: true });
    } catch (reason) {
      setError(errorKey(reason));
    }
  }

  function settings() {
    if (editing) {
      return (
        <>
          {access ? (
            <DetailsForm initial={race} onSave={edit} />
          ) : (
            <CodeForm organizer onSubmit={unlock} />
          )}
          <button className="secondary" onClick={() => showEditor(false)}>
            {t.cancel}
          </button>
        </>
      );
    }
    return (
      <>
        {access ? (
          <Invitation station={race.station} access={access} />
        ) : (
          <p className="muted">{session ? text.stationHint : text.unlockHint}</p>
        )}
        <button
          className="secondary"
          disabled={unsynced || (!!access && board.locked)}
          onClick={() => showEditor(true)}
        >
          {access ? <Pencil size={18} /> : <LockKeyhole size={18} />}
          {t.edit}
        </button>
        {!session && !access && race.phones === 2 && (
          <Link className="secondary" to="/join" state={{ fromEvent: true }}>
            {t.join}
          </Link>
        )}
        {access?.ownerToken && (
          <button className="danger" disabled={unsynced} onClick={remove}>
            <Trash2 size={17} />
            {t.remove}
          </button>
        )}
      </>
    );
  }

  function contents() {
    if (tab === 'event') return settings();
    if (!sync.ready)
      return <p className="muted">{sync.status === 'connecting' ? t.loading : text.unavailable}</p>;
    if (tab === 'riders')
      return <Riders race={race} board={board} dispatch={dispatch} token={access?.organizerCode} />;
    if (timing)
      return (
        <Timing race={race} board={board} station={timing} dispatch={dispatch} now={sync.now}>
          {access && <RaceControls sync={sync} screen="timing" />}
        </Timing>
      );
    return (
      <>
        <Results race={race} board={board} />
        {access && <RaceControls sync={sync} screen="results" />}
      </>
    );
  }

  return (
    <section className="page race-day">
      <div className="flex items-center justify-between gap-2">
        {editing ? <HistoryBack /> : <Back to="/races" label={t.races} />}
        <SyncStatus sync={sync} />
      </div>
      <div>
        <p className="eyebrow">
          {text[board.phase]} · {race.phones === 1 ? t.one : t.two}
        </p>
        <h1 className="wrap-anywhere">{race.name}</h1>
      </div>
      <RaceTabs selected={tab} hasAccess={!!station} />
      {state?.created && access && tab === 'riders' && (
        <div className="creation-note">
          <span>{t.saved}</span>
          <Link to="?tab=event" state={{ fromTab: tab }}>
            {race.phones === 2 ? t.invite : t.organizerCode}
            <ChevronRight size={16} />
          </Link>
        </div>
      )}
      {!editing && (tab === 'event' || timing) && (
        <div className={timing ? 'station-summary' : 'panel grid gap-2'}>
          {session && station === session.station && (state?.station || tab === 'event') && (
            <p className="eyebrow">{t.joined}</p>
          )}
          {station && (
            <div className="flex items-center justify-between">
              <h2>
                {t.station}: {t[station]}
              </h2>
              {timing && access && race.phones === 2 && (
                <button
                  className="station-swap"
                  title={text.swap}
                  aria-label={text.swap}
                  onClick={() => setView(station === 'start' ? 'finish' : 'start')}
                >
                  <ArrowLeftRight size={20} />
                </button>
              )}
            </div>
          )}
          <div className="muted flex flex-wrap justify-between gap-2">
            <time dateTime={race.date}>{date}</time>
            <span>
              {t.interval} · {race.intervalSeconds} s
            </span>
          </div>
        </div>
      )}
      {state?.persisted === false && <p role="alert">{t.limitedStorage}</p>}
      {state?.stationPersisted === false && <p role="alert">{t.limitedStationStorage}</p>}
      {station && <SyncWarnings sync={sync} />}
      {sync.status === 'missing' ? <p role="alert">{t.notFound}</p> : contents()}
      {error && <p role="alert">{t[error]}</p>}
    </section>
  );
}
