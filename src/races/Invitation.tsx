import { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { api, type Organizer } from '../api';
import type { Station } from '../race';
import { useLanguage } from '../i18n/language';
import { StationInvite } from './StationInvite';
import { useClipboard } from './useClipboard';

function OrganizerCode({ code }: { code: string }) {
  const { t } = useLanguage();
  const { copy, status } = useClipboard(code);
  const copied = status === 'copied';

  return (
    <div className="grid gap-3">
      <output className="code text-center text-gold select-all" aria-label={t.organizerCode}>
        {code}
      </output>
      <button className="secondary" onClick={copy} aria-live="polite">
        {copied ? <Check size={18} /> : <Copy size={18} />}
        {copied ? t.codeCopied : t.copyCode}
      </button>
      {status === 'manual' && (
        <p role="status" className="muted text-center">
          {t.copyManually}
        </p>
      )}
    </div>
  );
}

type Props = {
  access: Organizer;
  station: Station;
  raceId: string;
  onPinChange: (joinCode: string) => void;
};

export function Invitation({ access, station, raceId, onPinChange }: Props) {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);

  async function rotate() {
    const { joinCode } = await api.rotatePin(raceId, access.organizerCode);
    onPinChange(joinCode);
  }

  return (
    <>
      {access.joinCode && (
        <StationInvite
          station={station === 'start' ? 'finish' : 'start'}
          code={access.joinCode}
          onRotate={rotate}
        />
      )}
      <section className="panel grid gap-3">
        <h2>{t.organizerCode}</h2>
        <p className="muted">{t.rememberCode}</p>
        <button className="secondary" aria-expanded={show} onClick={() => setShow(!show)}>
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
          {show ? t.hideCode : t.revealCode}
        </button>
        {show && <OrganizerCode code={access.organizerCode} />}
      </section>
    </>
  );
}
