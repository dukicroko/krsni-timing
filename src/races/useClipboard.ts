import { useEffect, useState } from 'react';

export function useClipboard(value: string) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timeout = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      // Some in-app browsers only allow copying selected text by hand.
      setStatus('manual');
    }
  }

  return { copy, status };
}
