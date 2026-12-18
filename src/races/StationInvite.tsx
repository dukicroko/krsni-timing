import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Check, Flag, Maximize2, Share2 } from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { useClipboard } from './useClipboard';
import './invitation.css';

function ShareLink({ link }: { link: string }) {
  const { t } = useLanguage();
  const { copy, status } = useClipboard(link);
  const copied = status === 'copied';

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ url: link });
        return;
      } catch (error) {
        // Closing the share sheet should leave the clipboard untouched.
        if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') {
          return;
        }
      }
    }
    await copy();
  }

  return (
    <div className="grid gap-2">
      <button className="primary" onClick={share} aria-live="polite">
        {copied ? <Check size={20} /> : <Share2 size={20} />}
        {copied ? t.copied : t.shareLink}
      </button>
      {status === 'manual' && (
        <>
          <input
            readOnly
            aria-label={t.inviteLink}
            onFocus={(e) => e.target.select()}
            value={link}
          />
          <p role="status" className="muted text-center">
            {t.copyManually}
          </p>
        </>
      )}
    </div>
  );
}

type Props = { code: string; station: 'start' | 'finish' };

export function StationInvite({ code, station }: Props) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = window.location.origin + '/join#' + code;
  const atStart = station === 'start';

  return (
    <section className="panel grid gap-4">
      <div className="grid gap-2">
        <h2>{t.invite}</h2>
        <p className="muted">{atStart ? t.inviteStart : t.inviteFinish}</p>
      </div>
      <button
        className="qr-preview"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <QRCodeSVG value={link} size={160} marginSize={4} aria-hidden="true" />
        <span>
          <Maximize2 size={20} className="mb-2 text-gold" />
          {t.enlargeQr}
        </span>
      </button>
      <ShareLink link={link} />
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="muted">
          {t.joinCode} · {t[station]}
        </span>
        <output className="code text-gold select-all" aria-label={t.joinCode}>
          {code}
        </output>
      </div>
      <dialog ref={dialog} className="qr-dialog" aria-label={t.invite} aria-describedby="scan-hint">
        <header className="flex items-center justify-between gap-3">
          <button className="back" onClick={() => dialog.current?.close()}>
            <ArrowLeft size={20} /> {t.back}
          </button>
          <span className="flex items-center gap-2 font-semibold text-gold">
            <Flag size={18} /> {t[station]}
          </span>
        </header>
        <div className="qr-large">
          <QRCodeSVG value={link} size={640} marginSize={4} title={t.joinCode} />
        </div>
        <footer className="grid gap-4 text-center">
          <p id="scan-hint">{atStart ? t.scanStart : t.scanFinish}</p>
          <ShareLink link={link} />
        </footer>
      </dialog>
    </section>
  );
}
