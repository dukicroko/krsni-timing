import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { normalizedText } from '../board/riderRules';
import type { Rider } from '../board/types';
import { useTimingText } from './language';

export function clockTime(at: number) {
  const time = new Date(at);
  return (
    time.toTimeString().slice(0, 8) +
    '.' +
    String(Math.floor(time.getMilliseconds() / 10)).padStart(2, '0')
  );
}

export function riderLabel(rider: Rider) {
  return '#' + rider.bib + ' ' + rider.name;
}

export function UpNext({ rider }: { rider?: Rider }) {
  const t = useTimingText();
  return (
    <p className="text-left text-sm font-semibold wrap-anywhere">
      <span className="text-gold">{t.next}:</span> {rider ? riderLabel(rider) : '—'}
    </p>
  );
}

export function RiderName({ rider, run }: { rider: Rider; run?: number }) {
  const t = useTimingText();
  return (
    <span className="timing-name">
      {run ? (
        <>
          {rider.name}{' '}
          <small>
            {t.run} {run}
          </small>
        </>
      ) : (
        <>
          <b>#{rider.bib}</b> {rider.name}
        </>
      )}
    </span>
  );
}

type TapProps = {
  label: string;
  className: string;
  children: ReactNode;
  now: () => number;
  onTap: (at: number) => void;
  disabled?: boolean;
};

// Timestamp the initial contact. Commit only on click so scrolling never records a time.
export function TapButton({ label, className, children, now, onTap, disabled }: TapProps) {
  const contact = useRef<number | null>(null);
  return (
    <button
      aria-label={label}
      className={className}
      disabled={disabled}
      onPointerDown={(event) => {
        if (event.isPrimary && event.button === 0) contact.current = now();
      }}
      onPointerCancel={() => {
        contact.current = null;
      }}
      onClick={(event) => {
        const at = event.detail === 0 ? now() : (contact.current ?? now());
        contact.current = null;
        onTap(at);
      }}
    >
      {children}
    </button>
  );
}

type DialogProps = { title: string; close: () => void; children: ReactNode };

export function TimingDialog({ title, close, children }: DialogProps) {
  const t = useTimingText();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="timing-dialog" aria-label={title} onCancel={close}>
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="wrap-anywhere">{title}</h2>
        <button className="timing-icon" aria-label={t.close} onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}

type PickerProps = Omit<DialogProps, 'children'> & {
  riders: Rider[];
  choose: (rider: Rider) => void;
};

export function RiderPicker({ riders, title, close, choose }: PickerProps) {
  const t = useTimingText();
  const [query, setQuery] = useState('');
  const search = normalizedText(query.trim());
  const shown = riders.filter((rider) => normalizedText(riderLabel(rider)).includes(search));
  return (
    <TimingDialog title={title} close={close}>
      <input
        type="search"
        value={query}
        aria-label={t.search}
        placeholder={t.search}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="mt-3 grid gap-2">
        {shown.map((rider) => (
          <button key={rider.id} className="secondary" onClick={() => choose(rider)}>
            {riderLabel(rider)}
          </button>
        ))}
        {!shown.length && <p className="muted">{riders.length ? t.noMatches : t.waiting}</p>}
      </div>
    </TimingDialog>
  );
}
