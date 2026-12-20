function pair(value: number) {
  return String(value).padStart(2, '0');
}

// Round the whole duration first so a hundredth can carry into the next minute.
export function elapsed(ms: number): string {
  const hundredths = Math.max(0, Math.round(ms / 10));
  const minutes = Math.floor(hundredths / 6000);
  const seconds = Math.floor(hundredths / 100) % 60;
  return `${pair(minutes)}:${pair(seconds)}.${pair(hundredths % 100)}`;
}

// Avoid reporting a dead heat when the stored times differ by a few milliseconds.
export function gapTime(ms: number) {
  return ms > 0 && ms < 10 ? '<00:00.01' : elapsed(ms);
}
