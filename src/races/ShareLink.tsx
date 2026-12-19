import { Check, Share2 } from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { useClipboard } from './useClipboard';

type Props = {
  link: string;
  label?: string;
  linkLabel?: string;
  className?: string;
};

export function ShareLink({ link, label, linkLabel, className = 'primary' }: Props) {
  const { t } = useLanguage();
  const { copy, status } = useClipboard(link);
  const copied = status === 'copied';

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url: link });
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
      <button className={className} onClick={share} aria-live="polite">
        {copied ? <Check size={20} /> : <Share2 size={20} />}
        {copied ? t.copied : (label ?? t.shareLink)}
      </button>
      {status === 'manual' && (
        <>
          <input
            readOnly
            aria-label={linkLabel ?? t.inviteLink}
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
