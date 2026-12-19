import { useState } from 'react';
import { Upload } from 'lucide-react';
import { categories, type Category, type Dispatch, type Profile, type Rider } from '../board/types';
import { useLabels } from './labels';
import { CategoryButtons } from './RiderEditor';
import { makeRiders, parseList, type Entry } from './roster';

type Props = {
  riders: Rider[];
  directory: Profile[];
  dispatch: Dispatch;
  onClose: () => void;
};

export function PasteRiders({ riders, directory, dispatch, onClose }: Props) {
  const t = useLabels();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Profile[]>([]);
  const [duplicates, setDuplicates] = useState(0);
  const [error, setError] = useState('');
  const missing = rows.some((row) => !row.category);

  async function load(file?: File) {
    if (!file) return;
    if (file.size > 1_000_000) return setError(t.fileError);
    try {
      setText(await file.text());
      setError('');
    } catch {
      setError(t.fileError);
    }
  }

  function review() {
    try {
      const result = parseList(text, riders, directory);
      if (!result.rows.length) return setError(result.duplicates ? t.duplicate : t.malformed);
      if (result.rows.length + riders.length > 500) return setError(t.limit);
      setRows(result.rows);
      setDuplicates(result.duplicates);
      setError('');
    } catch {
      setError(t.malformed);
    }
  }

  function assign(category: Category, index?: number) {
    setRows(
      rows.map((row, i) =>
        (index === undefined ? !row.category : i === index) ? { ...row, category } : row,
      ),
    );
  }

  function save() {
    if (!rows.every((row): row is Entry => row.category !== null)) return;
    if (dispatch({ type: 'add', riders: makeRiders(rows, riders) })) onClose();
    else setError(t.changed);
  }

  if (!rows.length) {
    return (
      <div className="grid gap-4">
        <p className="muted">{t.format}</p>
        <textarea
          className="rider-text"
          aria-label={t.paste}
          placeholder={'Ivan Horvat, BK Split, Senior\nAna Kovač, , Junior'}
          rows={6}
          value={text}
          maxLength={1_000_000}
          onChange={(event) => setText(event.target.value)}
        />
        <label className="secondary cursor-pointer has-focus-visible:outline-2">
          <Upload size={19} />
          {t.file}
          <input
            className="sr-only"
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            onChange={(event) => load(event.target.files?.[0])}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!text.trim()} onClick={review}>
          {t.review}
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="muted">{t.privacy}</p>
      {duplicates > 0 && (
        <p>
          {t.skipped} · {duplicates}
        </p>
      )}
      {missing && (
        <fieldset>
          <legend className="mb-2">{t.missing}</legend>
          <CategoryButtons choose={assign} />
        </fieldset>
      )}
      <ul className="rider-rows max-h-[42dvh] overflow-y-auto">
        {rows.map((row, index) => (
          <li key={index} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 wrap-anywhere">
              <strong>{row.name}</strong>
              {row.club && <span className="muted block">{row.club}</span>}
            </span>
            <select
              className="rider-select"
              aria-label={t.category + ' · ' + row.name}
              value={row.category ?? ''}
              onChange={(event) => assign(event.target.value as Category, index)}
            >
              <option value="" disabled>
                {t.category}
              </option>
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={missing} onClick={save}>
        {t.add} · {rows.length}
      </button>
      <button className="secondary" onClick={() => setRows([])}>
        {t.retry}
      </button>
    </div>
  );
}
