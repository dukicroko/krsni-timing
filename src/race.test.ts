import { describe, expect, it } from 'vitest';
import { isRaceDetails, isRaceSetup, type RaceDetails } from './race';

const details: RaceDetails = {
  name: 'Kršni kup',
  date: '2028-02-29',
  intervalSeconds: 30,
};

describe('isRaceDetails', () => {
  it('accepts a leap day, an 80-character name and both interval limits', () => {
    expect(isRaceDetails({ ...details, name: 'a'.repeat(80), intervalSeconds: 1 })).toBe(true);
    expect(isRaceDetails({ ...details, intervalSeconds: 3600 })).toBe(true);
  });

  it.each(['', '   ', ' Cup', 'Cup ', 'A\nB', 'A\u007fB', 'a'.repeat(81), 42])(
    'rejects invalid name %j',
    (name) => {
      expect(isRaceDetails({ ...details, name })).toBe(false);
    },
  );

  it.each([
    '2027-02-29',
    '2028-04-31',
    '2028-13-01',
    '0000-01-01',
    '2028-2-1',
    '2028-01-01T00:00Z',
  ])('rejects invalid date %s', (date) => {
    expect(isRaceDetails({ ...details, date })).toBe(false);
  });

  it.each([0, 1.5, 3601, '30', NaN])('rejects invalid interval %s', (intervalSeconds) => {
    expect(isRaceDetails({ ...details, intervalSeconds })).toBe(false);
  });
});

describe('isRaceSetup', () => {
  it.each(['single', 'qualification', 'training'])('allows one or two phones for %s', (format) => {
    const race = { ...details, format };
    expect(isRaceSetup({ ...race, phones: 1, station: 'solo' })).toBe(true);
    expect(isRaceSetup({ ...race, phones: 2, station: 'start' })).toBe(true);
    expect(isRaceSetup({ ...race, phones: 2, station: 'finish' })).toBe(true);
  });

  it.each([
    { phones: 1, station: 'start' },
    { phones: 1, station: 'finish' },
    { phones: 2, station: 'solo' },
    { phones: 2, station: 'unknown' },
    { phones: 3, station: 'start' },
  ])('rejects invalid station assignment %j', (assignment) => {
    expect(isRaceSetup({ ...details, format: 'single', ...assignment })).toBe(false);
  });

  it('requires valid details and a supported format', () => {
    const setup = { ...details, phones: 1, station: 'solo', format: 'single' };
    expect(isRaceSetup({ ...setup, intervalSeconds: 0 })).toBe(false);
    expect(isRaceSetup({ ...setup, format: 'unknown' })).toBe(false);
    expect(isRaceSetup(details)).toBe(false);
    expect(isRaceSetup(null)).toBe(false);
  });
});
