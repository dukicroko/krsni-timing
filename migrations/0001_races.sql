CREATE TABLE races (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  phones INTEGER NOT NULL CHECK (phones IN (1, 2)),
  format TEXT NOT NULL CHECK (format IN ('single', 'qualification', 'training')),
  station TEXT NOT NULL CHECK (station IN ('start', 'finish', 'solo')),
  interval_seconds INTEGER NOT NULL CHECK (interval_seconds > 0),

  -- Separate roles so an invited timekeeper cannot edit or delete the event.
  organizer_hash TEXT NOT NULL,
  owner_hash TEXT NOT NULL,
  join_code TEXT UNIQUE,
  CHECK (
    (phones = 1 AND station = 'solo' AND join_code IS NULL) OR
    (phones = 2 AND station <> 'solo' AND join_code IS NOT NULL)
  )
);
