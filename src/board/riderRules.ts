import { categories, type Action, type Board, type Rider } from './types';

export function normalizedText(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

export function riderKey(rider: Pick<Rider, 'name' | 'club'>) {
  return JSON.stringify([normalizedText(rider.name), normalizedText(rider.club)]);
}

function isLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 80 &&
    value === value.trim() &&
    !/\p{Cc}/u.test(value)
  );
}

function validateRiders(riders: Rider[]) {
  if (riders.length > 500) throw new Error('Rider limit exceeded');
  const ids = new Set<string>();
  const bibs = new Set<number>();
  const names = new Set<string>();
  for (const rider of riders) {
    if (
      !rider ||
      typeof rider.id !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(rider.id) ||
      !isLabel(rider.name) ||
      !normalizedText(rider.name) ||
      !isLabel(rider.club) ||
      !categories.includes(rider.category) ||
      !Number.isInteger(rider.bib) ||
      rider.bib < 1 ||
      rider.bib > 9999 ||
      typeof rider.withdrawn !== 'boolean' ||
      Object.keys(rider).length !== 6
    ) {
      throw new Error('Invalid rider');
    }

    const key = riderKey(rider);
    if (ids.has(rider.id) || bibs.has(rider.bib) || names.has(key)) {
      throw new Error('Duplicate rider or bib');
    }
    ids.add(rider.id);
    bibs.add(rider.bib);
    names.add(key);
  }
  return riders;
}

type RosterAction = Extract<
  Action,
  { type: 'add' | 'edit' | 'reorder' | 'remove' | 'withdraw' | 'restore' }
>;

export function updateRiders(board: Board, action: RosterAction): Rider[] {
  const { riders, runs } = board;
  switch (action.type) {
    case 'add': {
      const additions = action.riders;
      if (!Array.isArray(additions) || !additions.length || additions.some((r) => r?.withdrawn)) {
        throw new Error('Invalid additions');
      }
      return validateRiders([...riders, ...additions]);
    }
    case 'reorder': {
      const ids = action.riderIds;
      if (
        board.phase === 'final' ||
        !Array.isArray(ids) ||
        ids.length !== riders.length ||
        new Set(ids).size !== ids.length
      ) {
        throw new Error('Invalid order');
      }
      const byId = new Map(riders.map((rider) => [rider.id, rider]));
      return ids.map((id) => {
        const rider = byId.get(id);
        if (!rider) throw new Error('Unknown rider');
        return rider;
      });
    }
  }

  const id = action.type === 'edit' ? action.rider?.id : action.riderId;
  const current = riders.find((rider) => rider.id === id);
  if (!current) throw new Error('Unknown rider');
  if (action.type === 'edit') {
    if (action.rider.withdrawn !== current.withdrawn) throw new Error('Use withdraw or restore');
    return validateRiders(riders.map((rider) => (rider === current ? action.rider : rider)));
  }

  const attempts = runs.filter((run) => run.riderId === id);
  if (action.type === 'remove') {
    if (attempts.length) throw new Error('Withdraw riders with recorded attempts');
    return riders.filter((rider) => rider !== current);
  }
  const withdrawn = action.type === 'withdraw';
  if (current.withdrawn === withdrawn || attempts.some((run) => run.status === 'racing')) {
    throw new Error('Cannot change withdrawal status');
  }
  return riders.map((rider) => (rider === current ? { ...rider, withdrawn } : rider));
}
