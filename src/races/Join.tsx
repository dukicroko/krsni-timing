import { useState, type SubmitEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { api, errorKey } from '../api';
import { Back, HistoryBack } from '../Layout';
import { useLanguage } from '../i18n/language';
import { rememberStation } from './access';

type CodeFormProps = {
  onSubmit: (code: string) => Promise<void>;
  organizer?: boolean;
  initialCode?: string;
};

export function CodeForm({ onSubmit, organizer, initialCode = '' }: CodeFormProps) {
  const { t } = useLanguage();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<keyof typeof t>();
  const [pending, setPending] = useState(false);
  // Invitations created before the PIN rollout keep their original code.
  const legacy = !organizer && initialCode.length === 8;
  const pin = !organizer && !legacy;
  const valid = pin ? /^\d{6}$/.test(code) : /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{8}$/.test(code);

  function update(value: string) {
    const next = value.toUpperCase().replace(/\s/g, '');
    if (pin ? /^\d{0,6}$/.test(next) : /^[A-Z0-9]{0,8}$/.test(next)) setCode(next);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || pending) return;
    setPending(true);
    setError(undefined);
    try {
      await onSubmit(code);
    } catch (reason) {
      setError(errorKey(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="panel grid gap-4" onSubmit={submit}>
      <label>
        {organizer ? t.organizerCode : legacy ? t.legacyCode : t.joinCode}
        <input
          type={organizer ? 'password' : 'text'}
          inputMode={pin ? 'numeric' : 'text'}
          className="code"
          value={code}
          required
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="characters"
          placeholder={pin ? '000 000' : '••••••••'}
          onChange={(event) => update(event.target.value)}
        />
      </label>
      {pin && <p className="muted">{t.codeHint}</p>}
      {error && <p role="alert">{t[error]}</p>}
      <button className="primary" disabled={pending || !valid}>
        {organizer ? t.unlock : t.joinAction}
        <ArrowRight />
      </button>
    </form>
  );
}

export function Join() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { hash, state } = useLocation();
  // A URL fragment keeps the invitation code out of the web server's access logs.
  const invitation = /^#(\d{6}|[A-Z0-9]{8})$/i.test(hash) ? hash.slice(1).toUpperCase() : '';

  async function join(code: string) {
    const { race, station, token } = await api.join(code);
    const stationPersisted = rememberStation(race.id, { station, token });
    await navigate('/races/' + race.id + '?tab=timing', {
      replace: true,
      state: { station, stationPersisted },
    });
  }

  return (
    <section className="page">
      {state?.fromEvent ? <HistoryBack /> : <Back to="/" label={t.home} />}
      <h1>{t.join}</h1>
      <CodeForm key={invitation} initialCode={invitation} onSubmit={join} />
    </section>
  );
}
