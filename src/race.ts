export type RaceDetails = {
  name: string;
  date: string;
  intervalSeconds: number;
};

export type Station = 'start' | 'finish' | 'solo';

export type RaceSetup = RaceDetails & {
  phones: 1 | 2;
  format: 'single' | 'qualification' | 'training';
  station: Station;
};

export type Race = RaceSetup & { id: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }

  // Round-trip in UTC because Date rolls February 30 into March.
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isRaceDetails(value: unknown): value is RaceDetails {
  if (!isRecord(value)) return false;
  const { name, date, intervalSeconds } = value;
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 80 &&
    name === name.trim() &&
    !/\p{Cc}/u.test(name) &&
    isCalendarDate(date) &&
    typeof intervalSeconds === 'number' &&
    Number.isInteger(intervalSeconds) &&
    intervalSeconds >= 1 &&
    intervalSeconds <= 3600
  );
}

export function isRaceSetup(value: unknown): value is RaceSetup {
  if (!isRecord(value)) return false;
  const { phones, format, station } = value;
  if (!isRaceDetails(value)) return false;
  if (format !== 'single' && format !== 'qualification' && format !== 'training') return false;
  return (
    (phones === 1 && station === 'solo') ||
    (phones === 2 && (station === 'start' || station === 'finish'))
  );
}
