import { useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { Back } from '../Layout';
import type { Race } from '../race';

export function Races() {
  const { lang, t } = useLanguage();
  const races = useLoaderData<Race[]>();
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = races.filter((race) => race.name.toLowerCase().includes(term));
  const date = new Intl.DateTimeFormat(lang === 'hr' ? 'hr' : 'en-GB', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });

  return (
    <section className="page">
      <Back to="/" label={t.home} />
      <div className="flex items-center justify-between gap-3">
        <h1>{t.races}</h1>
        <Link to="/" className="secondary">
          <Plus size={19} />
          {t.newEvent}
        </Link>
      </div>
      <label className="relative">
        <Search className="absolute left-4 top-4 text-stone-400" size={20} />
        <input
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          className="pl-12!"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {!matches.length && (
        <p className="muted text-center" role="status">
          {races.length ? t.noMatches : t.empty}
        </p>
      )}
      <ul className="grid gap-3">
        {matches.map((race) => (
          <li key={race.id} className="min-w-0">
            <Link className="panel race-row" to={'/races/' + race.id}>
              <div className="min-w-0">
                <time className="eyebrow" dateTime={race.date}>
                  {date.format(new Date(race.date))}
                </time>
                <h2 className="wrap-anywhere">{race.name}</h2>
                <p className="muted">
                  {t[race.format]} · {race.phones === 1 ? t.one : t.two}
                </p>
              </div>
              <ChevronRight className="shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
