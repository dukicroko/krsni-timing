import { useState, type SubmitEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { errorKey } from '../api';
import { useLanguage } from '../i18n/language';
import { isRaceDetails, type RaceDetails } from '../race';

type Props = {
  initial?: RaceDetails;
  onSave: (details: RaceDetails) => Promise<void>;
};

function today() {
  const now = new Date();
  const localTime = now.getTime() - now.getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 10);
}

export function DetailsForm({ initial, onSave }: Props) {
  const { t } = useLanguage();
  const seconds = initial?.intervalSeconds ?? 60;
  const [interval, setIntervalChoice] = useState([30, 60].includes(seconds) ? seconds : 'custom');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<keyof typeof t>();

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const details = {
      name: String(data.get('name')).trim(),
      date: String(data.get('date')),
      intervalSeconds: interval === 'custom' ? Number(data.get('seconds')) : interval,
    };
    if (!isRaceDetails(details)) return setError('invalid');

    setPending(true);
    setError(undefined);
    try {
      await onSave(details);
    } catch (reason) {
      setError(errorKey(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="panel grid gap-5" onSubmit={submit}>
      <label>
        {t.name}
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={initial?.name}
          placeholder={t.nameHint}
        />
      </label>
      <label>
        {t.date}
        <input
          type="date"
          name="date"
          min="0001-01-01"
          max="9999-12-31"
          required
          defaultValue={initial?.date ?? today()}
        />
      </label>
      <fieldset>
        <legend>{t.interval}</legend>
        <div className="intervals">
          {[30, 60, 'custom'].map((value) => (
            <label key={value}>
              <input
                className="sr-only"
                type="radio"
                name="interval"
                value={value}
                checked={interval === value}
                onChange={() => setIntervalChoice(value)}
              />
              {value === 'custom' ? t.custom : value + ' s'}
            </label>
          ))}
        </div>
        {interval === 'custom' && (
          <label className="mt-4">
            {t.seconds}
            <input
              type="number"
              inputMode="numeric"
              name="seconds"
              min={1}
              max={3600}
              required
              defaultValue={seconds !== 30 && seconds !== 60 ? seconds : undefined}
            />
          </label>
        )}
        <p className="muted mt-2">{t.guide}</p>
      </fieldset>
      {error && <p role="alert">{t[error]}</p>}
      <button className="primary" disabled={pending}>
        {initial ? t.save : t.create}
        <ArrowRight />
      </button>
      <p className="muted text-center">{t.publicNotice}</p>
    </form>
  );
}
