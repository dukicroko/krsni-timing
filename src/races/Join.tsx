import { useState, type SubmitEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { api, errorKey } from '../api';
import { Back } from '../Layout';
import { useLanguage } from '../i18n/language';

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

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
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
        {organizer ? t.organizerCode : t.joinCode}
        <input
          type={organizer ? 'password' : 'text'}
          className="code"
          value={code}
          required
          minLength={8}
          maxLength={8}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="characters"
          placeholder="••••••••"
          onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
      </label>
      {!organizer && <p className="muted">{t.codeHint}</p>}
      {error && <p role="alert">{t[error]}</p>}
      <button className="primary" disabled={pending || code.length !== 8}>
        {organizer ? t.unlock : t.joinAction}
        <ArrowRight />
      </button>
    </form>
  );
}

export function Join() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { hash } = useLocation();
  // A URL fragment keeps the invitation code out of the web server's access logs.
  const invitation = /^#[A-Z0-9]{8}$/.test(hash) ? hash.slice(1) : '';

  async function join(code: string) {
    const { race, station } = await api.join(code);
    await navigate('/races/' + race.id, { replace: true, state: { station } });
  }

  return (
    <section className="page">
      <Back to="/" label={t.home} />
      <h1>{t.join}</h1>
      <CodeForm initialCode={invitation} onSubmit={join} />
    </section>
  );
}
