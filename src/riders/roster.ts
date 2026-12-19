import { normalizedText, riderKey } from '../board/riderRules';
import { categories, type Category, type Profile, type Rider } from '../board/types';

export type Entry = Profile & { category: Category };

export function nextBib(riders: Rider[]) {
  const taken = new Set(riders.map((rider) => rider.bib));
  let bib = 1;
  while (taken.has(bib)) bib++;
  return bib;
}

// List order and race numbers are independent. Never renumber existing riders.
export function makeRiders(entries: Entry[], existing: Rider[]): Rider[] {
  const taken = new Set(existing.map((rider) => rider.bib));
  let bib = 1;
  return entries.map(({ name, club, category }) => {
    while (taken.has(bib)) bib++;
    return { id: crypto.randomUUID(), bib: bib++, name, club, category, withdrawn: false };
  });
}

// One CSV record per line. Quoted cells may contain separators and escaped quotes.
function cells(line: string, separator: string) {
  const values: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === separator && !quoted) {
      values.push(value.trim());
      value = '';
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error('Unclosed quote');
  return [...values, value.trim()];
}

function readCategory(value: string) {
  const key = normalizedText(value).replace(/[ -]/g, '');
  return categories.find((category) => category.toLowerCase().replace('-', '') === key) ?? null;
}

export function parseList(text: string, existing: Rider[], directory: Profile[]) {
  const lines = text.split(/\r\n?|\n/).filter((line) => line.trim());
  if (!lines.length) throw new Error('Empty list');
  const first = lines[0].replace(/"[^"]*"/g, '');
  const separator = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const columns = cells(lines[0], separator).map(normalizedText);
  const nameColumn = columns.findIndex((column) =>
    ['name', 'rider name', 'ime', 'ime i prezime'].includes(column),
  );
  const hasHeader = nameColumn !== -1;
  const clubColumn = columns.findIndex((column) => ['club', 'klub'].includes(column));
  const categoryColumn = columns.findIndex((column) => ['category', 'kategorija'].includes(column));

  const seen = new Set(existing.map(riderKey));
  const known = new Map(directory.map((profile) => [riderKey(profile), profile.category]));
  const rows: Profile[] = [];
  let duplicates = 0;
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const row = cells(line, separator);
    if (!hasHeader && row.length > 3) throw new Error('Unexpected columns');
    const name = row[hasHeader ? nameColumn : 0];
    const shortRow = !hasHeader && row.length === 2 && readCategory(row[1]);
    const club = shortRow ? '' : (row[hasHeader ? clubColumn : 1] ?? '');
    const rawCategory = row[hasHeader ? categoryColumn : 2];
    if (!name || name.length > 80 || club.length > 80 || /\p{Cc}/u.test(name + club)) {
      throw new Error('Invalid rider');
    }
    const key = riderKey({ name, club });
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    const category = shortRow || (rawCategory ? readCategory(rawCategory) : known.get(key)) || null;
    rows.push({ name, club, category });
  }
  return { rows, duplicates };
}
