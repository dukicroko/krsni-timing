import { expect, it } from 'vitest';
import { makeRiders, nextBib, parseList } from './roster';

const ana = { name: 'Ana Kovač', club: 'BK Split', category: 'Junior' } as const;

it('imports pasted names in order and leaves unknown categories for the organizer', () => {
  const { rows } = parseList(
    '  Luka   \r\n\r\nIva\nĐuro, E-Bike',
    [],
    [{ name: 'Luka', club: '', category: 'Senior' }],
  );
  expect(rows).toEqual([
    { name: 'Luka', club: '', category: 'Senior' },
    { name: 'Iva', club: '', category: null },
    { name: 'Đuro', club: '', category: 'E-Bike' },
  ]);
});

it('matches normalized name and club, preserving an explicit category over a remembered one', () => {
  const existing = makeRiders([ana], []);
  const text =
    'Name,Club,Category\nANA KOVAC,BK  Split,Junior\nAna Kovač,BK Zagreb,Senior\nAna Kovac,BK Zagreb,Senior';
  const imported = parseList(text, existing, []);
  expect(imported.duplicates).toBe(2);
  expect(imported.rows).toEqual([{ name: ana.name, club: 'BK Zagreb', category: 'Senior' }]);
  const changes = parseList('Ana Kovac,BK Split,e bike', [], [ana]);
  expect(changes.rows[0].category).toBe('E-Bike');
});

it('reads Croatian headers, reordered columns, quoted separators and escaped quotes', () => {
  const csv = '\uFEFFKategorija;Klub;Ime i prezime\nJUNIOR;"BK ""Jadran""; Split";Ana Kovač';
  const { rows } = parseList(csv, [], []);
  expect(rows).toEqual([{ ...ana, club: 'BK "Jadran"; Split' }]);
  expect(parseList('Ana Kovač\tBK Split\tjunior', [], []).rows).toEqual([ana]);
});

it('rejects malformed or oversized entries and marks an unrecognized category for review', () => {
  for (const bad of ['', ',BK Split', '"Ana', 'A,B,C,D', 'A'.repeat(81)]) {
    expect(() => parseList(bad, [], [])).toThrow();
  }
  expect(parseList('Ana Kovač,BK Split,Unknown', [], [ana]).rows[0].category).toBeNull();
});

it('reuses free numbers without renumbering existing riders or changing insertion order', () => {
  const existing = [{ ...makeRiders([ana], [])[0], bib: 2 }];
  const entries = Array.from({ length: 100 }, (_, index) => ({
    ...ana,
    name: 'Rider ' + (index + 1),
  }));
  const added = makeRiders(entries, existing);
  expect(nextBib(existing)).toBe(1);
  expect(added.slice(0, 3).map((rider) => rider.bib)).toEqual([1, 3, 4]);
  expect(added.at(-1)).toMatchObject({ name: 'Rider 100', bib: 101, withdrawn: false });
  expect(new Set(added.map((rider) => rider.id)).size).toBe(100);
  expect(existing[0].bib).toBe(2);
});
