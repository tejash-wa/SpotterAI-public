import * as SQLite from 'expo-sqlite';

import type { FieldTestCondition } from '../speech/fieldTest';

export interface SpeechTrial {
  id: string;
  recordedAt: string;
  condition: FieldTestCondition;
  setupNote: string;
  expected: string;
  modelId: string;
  captureMode: 'fixed4s' | 'vad' | 'system';
  transcript: string;
  captureMs: number | null;
  decodeMs: number | null;
  speechMs: number | null;
  endpointDetected: boolean | null;
  error: string | null;
}

export async function openSpeechFieldTestDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('speech-field-test.db');
  await db.execAsync(`CREATE TABLE IF NOT EXISTS speech_trials (
    id TEXT PRIMARY KEY,
    recorded_at TEXT NOT NULL,
    condition TEXT NOT NULL,
    setup_note TEXT NOT NULL,
    expected TEXT NOT NULL,
    model_id TEXT NOT NULL DEFAULT 'zipformer-small-en-int8',
    capture_mode TEXT NOT NULL DEFAULT 'fixed4s',
    transcript TEXT NOT NULL,
    capture_ms REAL,
    decode_ms REAL,
    speech_ms REAL,
    endpoint_detected INTEGER,
    error TEXT
  )`);
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(speech_trials)');
  if (!columns.some((column) => column.name === 'model_id')) {
    await db.execAsync("ALTER TABLE speech_trials ADD COLUMN model_id TEXT NOT NULL DEFAULT 'zipformer-small-en-int8'");
  }
  if (!columns.some((column) => column.name === 'capture_mode')) {
    await db.execAsync("ALTER TABLE speech_trials ADD COLUMN capture_mode TEXT NOT NULL DEFAULT 'fixed4s'");
  }
  if (!columns.some((column) => column.name === 'speech_ms')) {
    await db.execAsync('ALTER TABLE speech_trials ADD COLUMN speech_ms REAL');
  }
  if (!columns.some((column) => column.name === 'endpoint_detected')) {
    await db.execAsync('ALTER TABLE speech_trials ADD COLUMN endpoint_detected INTEGER');
  }
  return db;
}

export async function saveSpeechTrial(db: SQLite.SQLiteDatabase, trial: SpeechTrial): Promise<void> {
  await db.runAsync(
    `INSERT INTO speech_trials
      (id, recorded_at, condition, setup_note, expected, model_id, capture_mode, transcript, capture_ms, decode_ms, speech_ms, endpoint_detected, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    trial.id, trial.recordedAt, trial.condition, trial.setupNote, trial.expected, trial.modelId, trial.captureMode, trial.transcript,
    trial.captureMs, trial.decodeMs, trial.speechMs,
    trial.endpointDetected === null ? null : Number(trial.endpointDetected), trial.error,
  );
}

export async function readSpeechTrials(db: SQLite.SQLiteDatabase): Promise<SpeechTrial[]> {
  const rows = await db.getAllAsync<{
    id: string; recorded_at: string; condition: FieldTestCondition; setup_note: string; expected: string; model_id: string;
    capture_mode: 'fixed4s' | 'vad' | 'system'; transcript: string; capture_ms: number | null; decode_ms: number | null;
    speech_ms: number | null; endpoint_detected: number | null; error: string | null;
  }>('SELECT * FROM speech_trials ORDER BY recorded_at, id');
  return rows.map((row) => ({
    id: row.id, recordedAt: row.recorded_at, condition: row.condition, setupNote: row.setup_note, expected: row.expected, modelId: row.model_id,
    captureMode: row.capture_mode, transcript: row.transcript, captureMs: row.capture_ms, decodeMs: row.decode_ms,
    speechMs: row.speech_ms, endpointDetected: row.endpoint_detected === null ? null : row.endpoint_detected === 1,
    error: row.error,
  }));
}

export async function clearSpeechTrials(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM speech_trials');
}
