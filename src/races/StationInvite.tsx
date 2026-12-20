import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Maximize2 } from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { ShareLink } from './ShareLink';
import './invitation.css';

type Props = { code: string; station: 'start' | 'finish' };

export function StationInvite({ code, station }: Props) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = window.location.origin + '/join#' + code;
  const atStart = station === 'start';
  const legacy = code.length === 8;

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
      <div className="flex items-center justify-between gap-3">
        <span className="muted text-balance">{legacy ? t.legacyCode : t.manualJoin}</span>
        <output
          className="code text-gold select-all whitespace-nowrap"
          aria-label={legacy ? t.legacyCode : t.joinCode}
        >
          {legacy ? code : code.slice(0, 3) + ' ' + code.slice(3)}
        </output>
      </div>
      <dialog ref={dialog} className="qr-dialog" aria-label={t.invite} aria-describedby="scan-hint">
        <header>
          <button className="back" onClick={() => dialog.current?.close()}>
            <ArrowLeft size={20} /> {t.back}
          </button>
        </header>
        <div className="qr-large">
          <QRCodeSVG
            value={link}
            size={640}
            marginSize={4}
            title={legacy ? t.legacyCode : t.joinCode}
          />
        </div>
        <footer className="grid gap-4 text-center">
          <p id="scan-hint">{atStart ? t.scanStart : t.scanFinish}</p>
          <ShareLink link={link} />
        </footer>
      </dialog>
    </section>
  );
}
