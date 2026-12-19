import { elapsedMs } from '../board/engine';
import { elapsed, gapTime } from '../board/format';
import type { Phase } from '../board/types';
import type { ResultLabels } from './labels';
import type { Standing } from './standings';

function cell(value: string | number | null) {
  const text = String(value ?? '');
  // A quoted rider or club name can still be interpreted as a spreadsheet formula.
  const safe = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function resultsCsv(rows: Standing[], phase: Phase, t: ResultLabels) {
  const title = phase === 'training' ? t.best : phase === 'single' ? t.time : t[phase];
  const columns = [t.rank, t.bib, t.rider, t.category, t.club, title, t.gap, t.status];
  const data = rows.map(({ rider, rank, best, gap, status, attempts }) => {
    const times: string[] = [];
    if (phase === 'training') {
      for (const run of attempts) {
        const time = elapsedMs(run);
        times[run.number - 1] = time === null ? t[run.status] : elapsed(time);
      }
    }
    return [
      rank,
      rider.bib,
      rider.name,
      rider.category,
      rider.club,
      best === null ? '' : elapsed(best),
      gap === null ? '' : gapTime(gap),
      t[status],
      ...times,
    ];
  });
  const width = Math.max(columns.length, ...data.map((line) => line.length));
  for (let n = 1; columns.length < width; n++) columns.push(`${t.run} ${n}`);
  return [columns, ...data]
    .map((line) => Array.from({ length: width }, (_, index) => cell(line[index])).join(','))
    .join('\r\n');
}

export function downloadCsv(text: string, filename: string) {
  const blob = new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
