import { DatabaseSync } from 'node:sqlite';

import * as SQLite from 'expo-sqlite';
import { expect, test, vi } from 'vitest';

import {
  openAudioFocusDatabase, readAudioFocusTrials, saveAudioFocusTrial, setAudioFocusObservation,
} from './audioFocusTestStore';

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn() }));

test('audio-focus observations survive a database reopen with unknown answers preserved', async () => {
  const nativeDb = new DatabaseSync(':memory:');
  const adapter = {
    execAsync: async (sql: string) => { nativeDb.exec(sql); },
    runAsync: async (sql: string, ...values: (string | number | null)[]) => { nativeDb.prepare(sql).run(...values); },
    getAllAsync: async <T>(sql: string): Promise<T[]> => nativeDb.prepare(sql).all() as T[],
  } as unknown as SQLite.SQLiteDatabase;
  vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue(adapter);

  const db = await openAudioFocusDatabase();
  await saveAudioFocusTrial(db, {
    id: 'cue-1', recordedAt: '2026-10-30T09:00:00.000Z', player: 'spotify', setupNote: 'earbuds',
    engine: 'system', focusRequestMs: 12, cueStartMs: 80, cuePlaybackMs: 1800,
    releaseAfterDoneMs: 2, focusGranted: true, focusAbandoned: true,
    ducked: null, restored: null, error: null,
  });
  await setAudioFocusObservation(db, 'cue-1', 'ducked', true);
  await openAudioFocusDatabase();
  expect(await readAudioFocusTrials(db)).toEqual([expect.objectContaining({
    id: 'cue-1', player: 'spotify', ducked: true, restored: null,
    focusGranted: true, focusAbandoned: true,
  })]);
  nativeDb.close();
});
