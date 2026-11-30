import * as SQLite from 'expo-sqlite';

import { initialSchemaSql, schemaVersion, workoutEventSchemaSql } from './schema';

const sampleExerciseId = 'spt8-sample-pec-fly';
const sampleSessionId = 'spt8-sample-chest-session';
const sampleSetId = 'spt8-sample-warmup';

export type SampleWorkout = {
  startedAt: string;
  setCount: number;
};

export async function openWorkoutDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('spotterai.db');
  await db.execAsync(initialSchemaSql);
  await db.execAsync(workoutEventSchemaSql);
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(workout_sets)');
  if (!columns.some((column) => column.name === 'outcome')) {
    await db.execAsync("ALTER TABLE workout_sets ADD COLUMN outcome TEXT NOT NULL DEFAULT 'completed'");
  }
  await db.runAsync(
    'INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
    1,
    new Date().toISOString(),
  );
  await db.runAsync(
    'INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
    schemaVersion,
    new Date().toISOString(),
  );
  return db;
}

export async function saveSampleWorkout(db: SQLite.SQLiteDatabase): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO exercises
      (id, name, primary_muscles_json, secondary_muscles_json, mental_cues_json,
       common_compensations_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    sampleExerciseId,
    'Seated pec fly',
    '["pectoralis major"]',
    '[]',
    '[]',
    '[]',
    now,
    now,
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO workout_sessions
      (id, started_at, coaching_mode, time_budget_min, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    sampleSessionId,
    now,
    'guided',
    45,
    now,
    now,
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO workout_sets
      (id, session_id, exercise_id, set_number, set_type, reps, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    sampleSetId,
    sampleSessionId,
    sampleExerciseId,
    1,
    'warm-up',
    12,
    now,
    now,
  );
}

export async function readSampleWorkout(
  db: SQLite.SQLiteDatabase,
): Promise<SampleWorkout | null> {
  const row = await db.getFirstAsync<{ started_at: string; set_count: number }>(
    `SELECT s.started_at, COUNT(ws.id) AS set_count
     FROM workout_sessions s
     LEFT JOIN workout_sets ws ON ws.session_id = s.id
     WHERE s.id = ?
     GROUP BY s.id`,
    sampleSessionId,
  );
  return row ? { startedAt: row.started_at, setCount: row.set_count } : null;
}
