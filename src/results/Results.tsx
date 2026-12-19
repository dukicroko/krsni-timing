import { useState } from 'react';
import { Download } from 'lucide-react';
import { elapsedMs } from '../board/engine';
import { elapsed, gapTime } from '../board/format';
import { categories, type Board, type Category } from '../board/types';
import { useLanguage } from '../i18n/language';
import type { Race } from '../race';
import { ShareLink } from '../races/ShareLink';
import { downloadCsv, resultsCsv } from './csv';
import { labels, type ResultLabels } from './labels';
import { standings, type Standing } from './standings';
import './results.css';

function TrainingRuns({ row, t }: { row: Standing; t: ResultLabels }) {
  return (
    <ol className="training-runs">
      {row.attempts.map((run) => {
        const time = elapsedMs(run);
        return (
          <li key={run.id}>
            {t.run} {run.number}
            <strong className={time !== null && time === row.best ? 'text-gold' : ''}>
              {time === null ? t[run.status] : elapsed(time)}
            </strong>
          </li>
        );
      })}
    </ol>
  );
}

function ResultTime({ row, t }: { row: Standing; t: ResultLabels }) {
  if (row.best === null) return <span className="muted">{t[row.status]}</span>;
  return (
    <>
      <strong className="font-mono font-medium">{elapsed(row.best)}</strong>
      {row.gap !== null && row.gap > 0 && (
        <span className="block text-sm text-neutral-300">
          <span className="sr-only">{t.gap} </span>
          {row.gap >= 10 && '+'}
          {gapTime(row.gap)}
        </span>
      )}
    </>
  );
}

export function Results({ race, board }: { race: Race; board: Board }) {
  const { lang } = useLanguage();
  const t = labels[lang];
  const [category, setCategory] = useState<Category>();
  const [showQualifying, setShowQualifying] = useState(false);
  const phase = showQualifying ? 'qualification' : board.phase;
  const rows = standings(board, phase, category);
  const link = window.location.origin + '/races/' + race.id + '?tab=results';

  function download() {
    const name = race.name.replace(/[^\p{L}\p{N}]+/gu, '-');
    const filename = [name, race.date, phase, category ?? 'overall'].join('-') + '.csv';
    downloadCsv(resultsCsv(rows, phase, t), filename);
  }

  return (
    <section className="results grid gap-4">
      <h2>{board.locked ? t.official : t.provisional}</h2>
      {race.format === 'qualification' && (
        <div role="group" aria-label={t.phase} className="result-filters">
          <button
            aria-pressed={phase === 'qualification'}
            onClick={() => setShowQualifying(board.phase === 'final')}
          >
            {t.qualification}
          </button>
          <button
            disabled={board.phase !== 'final'}
            aria-pressed={phase === 'final'}
            onClick={() => setShowQualifying(false)}
          >
            {t.final}
          </button>
        </div>
      )}
      <div role="group" aria-label={t.category} className="result-filters">
        {[undefined, ...categories].map((filter) => (
          <button
            key={filter ?? 'overall'}
            aria-pressed={category === filter}
            onClick={() => setCategory(filter)}
          >
            {filter ?? t.overall}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <ShareLink link={link} label={t.share} linkLabel={t.link} className="secondary" />
        <button
          className="secondary"
          onClick={download}
          aria-label={t.download}
          disabled={!rows.length}
        >
          <Download size={18} /> CSV
        </button>
      </div>
      {!rows.length ? (
        <p className="panel muted text-center">{board.riders.length ? t.noMatches : t.empty}</p>
      ) : (
        <table className="standings">
          <thead>
            <tr>
              <th scope="col" aria-label={t.rank}>
                #
              </th>
              <th scope="col">{t.rider}</th>
              <th scope="col">{phase === 'training' ? t.best : t.time}</th>
            </tr>
          </thead>
          {rows.map((row) => (
            <tbody key={row.rider.id}>
              <tr className={row.rank === 1 ? 'result-leader' : ''}>
                <td>{row.rank ?? '—'}</td>
                <th scope="row">
                  {row.rider.name}
                  <span className="muted block font-normal">
                    #{row.rider.bib} · {row.rider.category}
                    {row.rider.club && ' · ' + row.rider.club}
                  </span>
                  {row.status === 'withdrawn' && row.best !== null && (
                    <span className="muted">{t.withdrawn}</span>
                  )}
                </th>
                <td>
                  <ResultTime row={row} t={t} />
                </td>
              </tr>
              {phase === 'training' && row.attempts.length > 0 && (
                <tr>
                  <td colSpan={3}>
                    <TrainingRuns row={row} t={t} />
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      )}
    </section>
  );
}
