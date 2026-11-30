import { DatabaseSync } from 'node:sqlite';

import * as SQLite from 'expo-sqlite';
import { expect, test, vi } from 'vitest';

import { openSpeechFieldTestDatabase, readSpeechTrials, saveSpeechTrial } from './speechFieldTestStore';

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn() }));

test('existing speech trials gain a model label and remain available after migration', async () => {
  const nativeDb = new DatabaseSync(':memory:');
  nativeDb.exec(`CREATE TABLE speech_trials (
    id TEXT PRIMARY KEY, recorded_at TEXT NOT NULL, condition TEXT NOT NULL,
    setup_note TEXT NOT NULL, expected TEXT NOT NULL, transcript TEXT NOT NULL,
    capture_ms REAL, decode_ms REAL, error TEXT
  )`);
  nativeDb.prepare(`INSERT INTO speech_trials
    (id, recorded_at, condition, setup_note, expected, transcript, capture_ms, decode_ms, error)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('old', '2026-10-20T11:42:23.249Z', 'actual gym', '', 'done', 'START MY SET', 4230, 110, null);
  const adapter = {
    execAsync: async (sql: string) => { nativeDb.exec(sql); },
    runAsync: async (sql: string, ...values: (string | number | null)[]) => { nativeDb.prepare(sql).run(...values); },
    getAllAsync: async <T>(sql: string): Promise<T[]> => nativeDb.prepare(sql).all() as T[],
  } as unknown as SQLite.SQLiteDatabase;
  vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue(adapter);

  const db = await openSpeechFieldTestDatabase();
  await saveSpeechTrial(db, {
    id: 'new', recordedAt: '2026-10-22T10:00:00.000Z', condition: 'quiet', setupNote: '',
    expected: 'done', modelId: 'sensevoice-small-int8', captureMode: 'vad', transcript: 'done',
    captureMs: 1200, decodeMs: 230, speechMs: 850, endpointDetected: true, error: null,
  });
  await saveSpeechTrial(db, {
    id: 'system', recordedAt: '2026-10-22T10:01:00.000Z', condition: 'quiet', setupNote: '',
    expected: 'done', modelId: 'android-on-device', captureMode: 'system', transcript: 'done',
    captureMs: 1250, decodeMs: 190, speechMs: 900, endpointDetected: true, error: null,
  });
  expect((await readSpeechTrials(db)).map((trial) => [trial.id, trial.modelId, trial.captureMode, trial.endpointDetected])).toEqual([
    ['old', 'zipformer-small-en-int8', 'fixed4s', null],
    ['new', 'sensevoice-small-int8', 'vad', true],
    ['system', 'android-on-device', 'system', true],
  ]);
  await openSpeechFieldTestDatabase();
  expect(await readSpeechTrials(db)).toHaveLength(3);
  nativeDb.close();
});
