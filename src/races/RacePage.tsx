import { useState } from 'react';
import { useLoaderData, useLocation, useNavigate } from 'react-router';
import { LockKeyhole, Pencil, Trash2 } from 'lucide-react';
import { api, errorKey } from '../api';
import { Back } from '../Layout';
import { useLanguage } from '../i18n/language';
import type { Race, RaceDetails, Station } from '../race';
import { DetailsForm } from '../setup/DetailsForm';
import { forgetOrganizer, getOrganizer } from './access';
import { Invitation } from './Invitation';
import { CodeForm } from './Join';

export function RacePage() {
  const { lang, t } = useLanguage();
  const initial = useLoaderData<Race>();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [race, setRace] = useState(initial);
  const [access, setAccess] = useState(() => getOrganizer(race.id));
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<keyof typeof t>();
  const station: Station | undefined = state?.station ?? (access ? race.station : undefined);
  const date = new Date(race.date).toLocaleDateString(lang === 'hr' ? 'hr' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  });

  async function unlock(organizerCode: string) {
    // Another device may have edited the event since we opened this page.
    const { race: latest, joinCode } = await api.unlock(race.id, organizerCode);
    setRace(latest);
    setAccess({ organizerCode, joinCode });
  }

  async function edit(details: RaceDetails) {
    if (!access) return;
    setRace(await api.edit(race.id, details, access.organizerCode));
    setEditing(false);
  }

  async function remove() {
    if (!access?.ownerToken || !window.confirm(t.confirm)) return;
    try {
      await api.remove(race.id, access.ownerToken);
      forgetOrganizer(race.id);
      await navigate('/races', { replace: true });
    } catch (reason) {
      setError(errorKey(reason));
    }
  }

  return (
    <section className="page">
      <Back to="/races" label={t.races} />
      <div>
        <p className="eyebrow">
          {t[race.format]} · {race.phones === 1 ? t.one : t.two}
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
          <div className="panel grid gap-3">
            {state?.created && <p className="eyebrow">{t.saved}</p>}
            {state?.station && <p className="eyebrow">{t.joined}</p>}
            {station && (
              <h2>
                {t.station} · {t[station]}
              </h2>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              <time dateTime={race.date}>{date}</time>
              <span>
                {t.interval} · {race.intervalSeconds} s
              </span>
            </div>
            <p className="muted">{t.preview}</p>
          </div>
          {state?.persisted === false && <p role="alert">{t.limitedStorage}</p>}
          {access && <Invitation station={race.station} access={access} />}
          <button className="secondary" onClick={() => setEditing(true)}>
            {access ? <Pencil size={18} /> : <LockKeyhole size={18} />}
            {t.edit}
          </button>
          {access?.ownerToken && (
            <button className="danger" onClick={remove}>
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
