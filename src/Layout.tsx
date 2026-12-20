import { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Outlet, useLocation, useNavigate, useNavigation, useRouteError } from 'react-router';
import { useLanguage } from './i18n/language';
import { errorKey } from './api';

export function Layout() {
  const { t, lang, setLang } = useLanguage();
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="flex items-center gap-3" aria-label={t.home}>
          <img className="logo" src="/k.svg" alt="" width="50" height="50" />
          <span className="wordmark">
            <strong>KRŠNI TIMING</strong>
            <span>by Gaserska Škola</span>
          </span>
        </Link>
        <div className="switch" role="group" aria-label={t.language}>
          <button
            type="button"
            lang="en"
            aria-label="English"
            aria-pressed={lang === 'en'}
            onClick={() => setLang('en')}
          >
            EN
          </button>
          <button
            type="button"
            lang="hr"
            aria-label="Hrvatski"
            aria-pressed={lang === 'hr'}
            onClick={() => setLang('hr')}
          >
            HR
          </button>
        </div>
      </header>
      <main ref={main} key={pathname} tabIndex={-1} className="outline-none">
        {navigation.state === 'loading' ? <Loading /> : <Outlet />}
      </main>
    </div>
  );
}

export function Loading() {
  const { t } = useLanguage();
  return (
    <p role="status" className="muted mt-8 text-center">
      {t.loading}
    </p>
  );
}

export function Back({ to, label }: { to: string; label: string }) {
  return (
    <Link className="back" to={to}>
      <ArrowLeft size={20} /> {label}
    </Link>
  );
}

// Only use this for screens entered from inside the app. A direct invite
// opens without that history, so it gets a link to Home instead.
export function HistoryBack() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  return (
    <button className="back" onClick={() => navigate(-1)}>
      <ArrowLeft size={20} /> {t.back}
    </button>
  );
}

export function PageError() {
  const { t } = useLanguage();
  const error = useRouteError();
  return (
    <div className="page">
      <Back to="/" label={t.home} />
      <h1 role="alert">{error ? t[errorKey(error)] : t.notFound}</h1>
      {error != null && (
        <button className="secondary" onClick={() => location.reload()}>
          {t.retry}
        </button>
      )}
    </div>
  );
}
