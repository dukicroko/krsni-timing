import { useState } from 'react';
import { Link, useLoaderData, useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  ArrowLeftRight,
  ListOrdered,
  LockKeyhole,
  Pencil,
  Settings,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react';
import { api, errorKey, type Organizer } from '../api';
import { Back } from '../Layout';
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
  getStation,
  rememberOrganizer,
} from './access';
import { Invitation } from './Invitation';
import { CodeForm } from './Join';
import { useRaceText } from './labels';
import { RaceControls } from './RaceControls';
import { SyncStatus, SyncWarnings } from './SyncStatus';
import { useWakeLock } from './useWakeLock';
import './racePage.css';

function RaceTabs({ selected, timing }: { selected: string; timing: boolean }) {
  const text = useRaceText();
  const tabs = { riders: ListOrdered, timing: Timer, results: Trophy, event: Settings };
  return (
    <nav className="race-tabs" aria-label={text.section}>
      {Object.entries(tabs).map(([name, Icon]) => {
        if (name === 'timing' && !timing) return null;
        const label = text[name as keyof typeof tabs];
        return (
          <Link
            key={name}
            to={'?tab=' + name}
            aria-label={label}
            aria-current={selected === name ? 'page' : undefined}
            onClick={() => window.scrollTo(0, 0)}
          >
            <Icon size={18} />
            {name !== 'event' && label}
          </Link>
        );
      })}
    </nav>
  );
}

export function RacePage() {
  const { lang, t } = useLanguage();
  const text = useRaceText();
  const initial = useLoaderData<Race>();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [setup, setSetup] = useState(initial);
  const [access, setAccess] = useState(() => getOrganizer(initial.id));
  const [session] = useState(() => getStation(initial.id));
  const [view, setView] = useState<Station>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<keyof typeof t>();
  const sync = useBoard(setup, access?.organizerCode ?? session?.token);
  const { board, latestRace: race, dispatch } = sync;
  const station = view ?? session?.station ?? (access ? race.station : undefined);
  const tab = params.get('tab') || (access ? 'event' : session ? 'timing' : 'results');
  const timing = tab === 'timing' && station;
  const unsynced = !!(sync.pending || sync.conflicts.length || sync.otherPending);
  useWakeLock(!!timing && !editing && !board.locked);

  const date = new Date(race.date).toLocaleDateString(lang === 'hr' ? 'hr' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  });

  function storeAccess(updated: Organizer) {
    setAccess(updated);
    if (!rememberOrganizer(race.id, updated)) setError('limitedStorage');
  }

  async function unlock(organizerCode: string) {
    const { race: latest, joinCode } = await api.unlock(race.id, organizerCode);
    setSetup(latest);
    storeAccess({ organizerCode, joinCode });
  }

  async function edit(details: RaceDetails) {
    if (!access) return;
    setSetup(await api.edit(race.id, details, access.organizerCode));
    setEditing(false);
    window.scrollTo(0, 0);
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

  function contents() {
    if (tab === 'event')
      return (
        access && (
          <Invitation
            station={race.station}
            access={access}
            raceId={race.id}
            onPinChange={(joinCode) => storeAccess({ ...access, joinCode })}
          />
        )
      );
    if (!sync.ready)
      return <p className="muted">{sync.status === 'connecting' ? t.loading : text.unavailable}</p>;
    if (tab === 'riders')
      return <Riders race={race} board={board} dispatch={dispatch} token={access?.organizerCode} />;
    if (timing)
      return (
        <Timing race={race} board={board} station={timing} dispatch={dispatch} now={sync.now} />
      );
    return (
      <>
        <Results race={race} board={board} />
        {access && (
          <RaceControls
            sync={sync}
            onFinals={() => {
              void navigate('?tab=timing');
              window.scrollTo(0, 0);
            }}
          />
        )}
      </>
    );
  }

  return (
    <section className="page race-day">
      <div className="flex items-center justify-between gap-2">
        <Back to="/races" label={t.races} />
        <SyncStatus sync={sync} />
      </div>
      <div>
        <p className="eyebrow">
          {text[board.phase]} · {race.phones === 1 ? t.one : t.two}
        </p>
        <h1 className="wrap-anywhere">{race.name}</h1>
      </div>
      {editing ? (
        <>
          {access ? (
            <DetailsForm initial={race} onSave={edit} />
          ) : (
            <CodeForm organizer onSubmit={unlock} />
          )}
          <button className="secondary" onClick={() => setEditing(false)}>
            {t.cancel}
          </button>
        </>
      ) : (
        <>
          <RaceTabs selected={tab} timing={!!station} />
          {(tab === 'event' || timing) && (
            <div className={timing ? 'station-summary' : 'panel grid gap-2'}>
              {state?.created && <p className="eyebrow">{t.saved}</p>}
              {state?.station && <p className="eyebrow">{t.joined}</p>}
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
          {!!station && <SyncWarnings sync={sync} />}
          {sync.status === 'missing' ? <p role="alert">{t.notFound}</p> : contents()}
          {!access && tab === 'event' && (
            <Link className="primary" to="/join">
              {t.join}
            </Link>
          )}
          <button
            className="secondary"
            disabled={unsynced || (!!access && board.locked)}
            onClick={() => {
              setEditing(true);
              window.scrollTo(0, 0);
            }}
          >
            {access ? <Pencil size={18} /> : <LockKeyhole size={18} />}
            {t.edit}
          </button>
          {access?.ownerToken && tab === 'event' && (
            <button className="danger" disabled={unsynced} onClick={remove}>
              <Trash2 size={17} />
              {t.remove}
            </button>
          )}
          {error && <p role="alert">{t[error]}</p>}
        </>
      )}
    </section>
  );
}
