import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Eye, EyeOff } from 'lucide-react';
import type { Organizer } from '../api';
import type { Station } from '../race';
import { useLanguage } from '../i18n/language';

function StationInvite({ code, station }: { code: string; station: Station }) {
  const { t } = useLanguage();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle');
  const link = window.location.origin + '/join#' + code;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy('copied');
    } catch {
      setCopy('manual');
    }
  }

  return (
    <section className="panel flex flex-wrap items-center justify-between gap-5">
      <div className="grid gap-2">
        <h2>{t.invite}</h2>
        <p className="muted">
          {t.joinCode} · {t[station]}
        </p>
        <output className="code text-gold" aria-label={t.joinCode}>
          {code}
        </output>
        <button className="secondary" onClick={copyLink}>
          <Copy size={18} />
          {copy === 'copied' ? t.copied : t.copyLink}
        </button>
      </div>
      <QRCodeSVG value={link} size={136} marginSize={4} title={t.joinCode} className="rounded-lg" />
      {copy === 'manual' && (
        <input readOnly aria-label={t.copyLink} onFocus={(e) => e.target.select()} value={link} />
      )}
    </section>
  );
}

export function Invitation({ access, station }: { access: Organizer; station: Station }) {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);
  return (
    <>
      {access.joinCode && (
        <StationInvite station={station === 'start' ? 'finish' : 'start'} code={access.joinCode} />
      )}
      <section className="panel grid gap-3">
        <h2>{t.organizerCode}</h2>
        <p className="muted">{t.rememberCode}</p>
        <button className="secondary" aria-expanded={show} onClick={() => setShow(!show)}>
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
          {show ? t.hideCode : t.revealCode}
        </button>
        {show && (
          <output className="code text-center" aria-label={t.organizerCode}>
            {access.organizerCode}
          </output>
        )}
      </section>
    </>
  );
}
