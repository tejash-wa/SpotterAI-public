export const schemaVersion = 3;

export const workoutEventSchemaSql = `
CREATE TABLE IF NOT EXISTS workout_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  event_json TEXT NOT NULL,
  requested_at_ms INTEGER NOT NULL,
  recorded_at_ms INTEGER NOT NULL,
  write_duration_ms REAL
);
CREATE INDEX IF NOT EXISTS workout_events_by_session
  ON workout_events (session_id, id);
`;

export const initialSchemaSql = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  primary_muscles_json TEXT NOT NULL,
  secondary_muscles_json TEXT NOT NULL,
  mental_cues_json TEXT NOT NULL,
  common_compensations_json TEXT NOT NULL,
  svg_slug TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS workout_sessions (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  coaching_mode TEXT NOT NULL,
  time_budget_min INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS workout_session_plans (
  session_id TEXT PRIMARY KEY REFERENCES workout_sessions(id) ON DELETE CASCADE,
  plan_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workout_sets (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  set_number INTEGER NOT NULL,
  set_type TEXT NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  duration_sec REAL,
  predicted_duration_sec REAL,
  felt_target_muscle_score INTEGER,
  reported_pain_area TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  UNIQUE(session_id, exercise_id, set_number)
);

CREATE TABLE IF NOT EXISTS gym_machines (
  id TEXT PRIMARY KEY,
  local_photo_uri TEXT,
  r2_object_key TEXT,
  recognized_exercise_id TEXT REFERENCES exercises(id),
  custom_setup_note TEXT,
  vision_confidence REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS user_cadence_profiles (
  exercise_id TEXT PRIMARY KEY REFERENCES exercises(id),
  base_sec_per_rep REAL NOT NULL,
  fatigue_alpha REAL NOT NULL,
  observation_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  synced_at TEXT
);
`;

