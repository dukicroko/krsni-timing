CREATE TABLE IF NOT EXISTS race_boards (
  race_id TEXT PRIMARY KEY NOT NULL REFERENCES races(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS race_actions (
  race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  action_id TEXT NOT NULL,
  role TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (race_id, revision),
  UNIQUE (race_id, action_id)
);

CREATE TABLE IF NOT EXISTS rider_directory (
  identity TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  club TEXT NOT NULL,
  category TEXT NOT NULL
);
