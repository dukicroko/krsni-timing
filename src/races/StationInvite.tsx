import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Maximize2, RefreshCw } from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { errorKey } from '../api';
import { ShareLink } from './ShareLink';
import './invitation.css';

type Props = { code: string; station: 'start' | 'finish'; onRotate: () => Promise<void> };

export function StationInvite({ code, station, onRotate }: Props) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = window.location.origin + '/join#' + code;
  const atStart = station === 'start';
  const legacy = code.length === 8;
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<keyof typeof t>();

  async function rotate() {
    if (!window.confirm(t.confirmPin)) return;
    setPending(true);
    setNotice(undefined);
    try {
      await onRotate();
      setNotice('pinChanged');
    } catch (reason) {
      setNotice(errorKey(reason));
    } finally {
      setPending(false);
    }
  }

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
      <ShareLink key={link} link={link} />
      <div className="flex items-center justify-between gap-3">
        <span className="muted text-balance">{legacy ? t.legacyCode : t.manualJoin}</span>
        <output
          className="code text-gold select-all whitespace-nowrap"
          aria-label={legacy ? t.legacyCode : t.joinCode}
        >
          {legacy ? code : code.slice(0, 3) + ' ' + code.slice(3)}
        </output>
      </div>
      <button
        className="muted flex min-h-11 items-center justify-center gap-2"
        onClick={rotate}
        disabled={pending}
      >
        <RefreshCw size={16} /> {t.rotatePin}
      </button>
      {notice && (
        <p className="muted text-center" role={notice === 'pinChanged' ? 'status' : 'alert'}>
          {t[notice]}
        </p>
      )}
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
          <ShareLink key={link} link={link} />
        </footer>
      </dialog>
    </section>
  );
}
