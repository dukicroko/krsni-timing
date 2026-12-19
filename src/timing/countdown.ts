import { useEffect, useRef, useState } from 'react';
import type { Board } from '../board/types';

export function nextStartTarget(board: Board, intervalSeconds: number, solo: boolean) {
  if (board.armedAt === null) return null;
  let latest = board.armedAt;
  for (const run of board.runs) {
    if (run.phase !== board.phase) continue;
    // On a loop the next rider gets the full interval once the course clears.
    const anchor = solo ? (run.finish ?? run.dnfAt) : run.start;
    if (anchor != null) latest = Math.max(latest, anchor);
  }
  return latest + intervalSeconds * 1000;
}

export function countdown(seconds: number) {
  const magnitude = Math.abs(seconds);
  const minutes = String(Math.floor(magnitude / 60)).padStart(2, '0');
  return (seconds < 0 ? '+' : '') + minutes + ':' + String(magnitude % 60).padStart(2, '0');
}

function beep(context: AudioContext, final: boolean) {
  const tone = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  const end = start + (final ? 0.65 : 0.14);
  tone.frequency.value = final ? 1320 : 880;
  gain.gain.setValueAtTime(0.35, start);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  tone.connect(gain).connect(context.destination);
  tone.start(start);
  tone.stop(end);
}

// Always derive seconds from the target. A delayed or suspended tab must not drift
// or replay old beeps. This clock never dispatches a start.
export function useCountdown(target: number | null, now: () => number) {
  const audio = useRef<AudioContext | null>(null);
  const lastCue = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);

  // Mobile browsers need a user gesture to unlock audio.
  function enable() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => setMuted(true));
      setMuted(false);
    } catch {
      setMuted(true);
    }
  }

  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );

  useEffect(() => {
    if (target === null) return;
    function tick(deadline: number) {
      const remaining = deadline - now();
      const left = Math.ceil(remaining / 1000);
      setSeconds(left);
      const cue = deadline - left * 1000;
      if (muted || !audio.current || lastCue.current === cue || left * 1000 - remaining > 250)
        return;
      if (left === 10 || (left >= 0 && left <= 5)) {
        lastCue.current = cue;
        beep(audio.current, left === 0);
      }
    }
    tick(target);
    const timer = window.setInterval(() => tick(target), 100);
    return () => window.clearInterval(timer);
  }, [target, now, muted]);

  return {
    seconds,
    muted,
    play: () => {
      if (!muted) enable();
    },
    toggle: () => (muted ? enable() : setMuted(true)),
  };
}
