import * as SQLite from 'expo-sqlite';

export type MusicPlayer = 'spotify' | 'youtube-music' | 'apple-music';

export interface AudioFocusTrial {
  id: string;
  recordedAt: string;
  player: MusicPlayer;
  setupNote: string;
  engine: string | null;
  focusRequestMs: number | null;
  cueStartMs: number | null;
  cuePlaybackMs: number | null;
  releaseAfterDoneMs: number | null;
  focusGranted: boolean | null;
  focusAbandoned: boolean | null;
  ducked: boolean | null;
  restored: boolean | null;
  error: string | null;
}

export async function openAudioFocusDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('audio-focus-test.db');
  await db.execAsync(`CREATE TABLE IF NOT EXISTS audio_focus_trials (
    id TEXT PRIMARY KEY,
    recorded_at TEXT NOT NULL,
    player TEXT NOT NULL,
    setup_note TEXT NOT NULL,
    engine TEXT,
    focus_request_ms REAL,
    cue_start_ms REAL,
    cue_playback_ms REAL,
    release_after_done_ms REAL,
    focus_granted INTEGER,
    focus_abandoned INTEGER,
    ducked INTEGER,
    restored INTEGER,
    error TEXT
  )`);
  return db;
}

export async function saveAudioFocusTrial(db: SQLite.SQLiteDatabase, trial: AudioFocusTrial): Promise<void> {
  await db.runAsync(
    `INSERT INTO audio_focus_trials
      (id, recorded_at, player, setup_note, engine, focus_request_ms, cue_start_ms,
       cue_playback_ms, release_after_done_ms, focus_granted, focus_abandoned, ducked, restored, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    trial.id, trial.recordedAt, trial.player, trial.setupNote, trial.engine,
    trial.focusRequestMs, trial.cueStartMs, trial.cuePlaybackMs, trial.releaseAfterDoneMs,
    toDbBoolean(trial.focusGranted), toDbBoolean(trial.focusAbandoned),
    toDbBoolean(trial.ducked), toDbBoolean(trial.restored), trial.error,
  );
}

export async function setAudioFocusObservation(
  db: SQLite.SQLiteDatabase, id: string, observation: 'ducked' | 'restored', value: boolean,
): Promise<void> {
  await db.runAsync(`UPDATE audio_focus_trials SET ${observation} = ? WHERE id = ?`, Number(value), id);
}

export async function readAudioFocusTrials(db: SQLite.SQLiteDatabase): Promise<AudioFocusTrial[]> {
  const rows = await db.getAllAsync<{
    id: string; recorded_at: string; player: MusicPlayer; setup_note: string; engine: string | null;
    focus_request_ms: number | null; cue_start_ms: number | null; cue_playback_ms: number | null;
    release_after_done_ms: number | null; focus_granted: number | null; focus_abandoned: number | null;
    ducked: number | null; restored: number | null; error: string | null;
  }>('SELECT * FROM audio_focus_trials ORDER BY recorded_at, id');
  return rows.map((row) => ({
    id: row.id, recordedAt: row.recorded_at, player: row.player, setupNote: row.setup_note,
    engine: row.engine, focusRequestMs: row.focus_request_ms, cueStartMs: row.cue_start_ms,
    cuePlaybackMs: row.cue_playback_ms, releaseAfterDoneMs: row.release_after_done_ms,
    focusGranted: fromDbBoolean(row.focus_granted), focusAbandoned: fromDbBoolean(row.focus_abandoned),
    ducked: fromDbBoolean(row.ducked), restored: fromDbBoolean(row.restored), error: row.error,
  }));
}

function toDbBoolean(value: boolean | null): number | null {
  return value === null ? null : Number(value);
}

function fromDbBoolean(value: number | null): boolean | null {
  return value === null ? null : value === 1;
}
