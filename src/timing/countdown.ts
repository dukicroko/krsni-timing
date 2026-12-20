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

type Cue = { seconds: number; delay: number; offset: number; duration: number };

// The original Kršni Timing recording starts each beep 315 ms into its second.
// Play just that slice so the long tone starts at zero, even on a short interval.
export function countdownCue(remainingMs: number): Cue | null {
  const seconds = Math.max(0, Math.round(remainingMs / 1000));
  const delayMs = remainingMs - seconds * 1000;
  // Schedule one tick ahead. Never replay a missed cue after a suspended tab wakes.
  if (seconds > 5 || delayMs > 120 || delayMs < -250) return null;
  return {
    seconds,
    delay: Math.max(0, delayMs) / 1000,
    offset: 5 - seconds + 0.31,
    duration: seconds === 0 ? 0.54 : 0.34,
  };
}

async function loadRecording(context: AudioContext) {
  try {
    const response = await fetch('/start-countdown.mp3');
    if (!response.ok) return null;
    return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}

function beep(context: AudioContext, recording: AudioBuffer | null, cue: Cue) {
  const start = context.currentTime + cue.delay;
  if (recording) {
    const source = context.createBufferSource();
    source.buffer = recording;
    source.connect(context.destination);
    source.start(start, cue.offset, cue.duration);
    return source;
  }

  // Keep the original pitches if the phone can't load or decode the audio.
  const tone = context.createOscillator();
  const gain = context.createGain();
  const end = start + cue.duration;
  tone.type = 'square';
  tone.frequency.value = cue.seconds === 0 ? 977 : 488;
  gain.gain.setValueAtTime(0.35, start);
  gain.gain.exponentialRampToValueAtTime(0.15, start + 0.2);
  gain.gain.setValueAtTime(0.15, end - 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  tone.connect(gain).connect(context.destination);
  tone.start(start);
  tone.stop(end);
  return tone;
}

// Always derive seconds from the target. A delayed or suspended tab must not drift
// or replay old beeps. This clock never dispatches a start.
export function useCountdown(target: number | null, now: () => number) {
  const audio = useRef<AudioContext | null>(null);
  const recording = useRef<AudioBuffer | null | undefined>(undefined);
  const lastCue = useRef<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);

  // Mobile browsers need a user gesture to unlock audio.
  function enable() {
    try {
      if (!audio.current) {
        audio.current = new AudioContext();
        void loadRecording(audio.current).then((buffer) => {
          recording.current = buffer;
        });
      }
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
    let playing: AudioScheduledSourceNode | undefined;
    function tick(deadline: number) {
      const current = now();
      const remaining = deadline - current;
      setSeconds(Math.ceil(remaining / 1000));
      const cue = countdownCue(remaining);
      if (muted || audio.current?.state !== 'running' || !cue) return;
      const at = deadline - cue.seconds * 1000;
      if (lastCue.current === at) return;
      // Give a newly unlocked phone one tick to decode the first short countdown.
      if (recording.current === undefined && current - at < 90) return;
      lastCue.current = at;
      playing = beep(audio.current, recording.current ?? null, cue);
    }
    tick(target);
    const timer = window.setInterval(() => tick(target), 100);
    return () => {
      window.clearInterval(timer);
      playing?.stop();
    };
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
