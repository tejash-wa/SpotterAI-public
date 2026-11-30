import { DatabaseSync } from 'node:sqlite';

import * as SQLite from 'expo-sqlite';
import { afterEach, expect, test, vi } from 'vitest';

import { openWorkoutDatabase, readSampleWorkout, saveSampleWorkout } from './workoutStore';

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn() }));

const nativeDb = new DatabaseSync(':memory:');
const adapter = {
  execAsync: async (sql: string) => { nativeDb.exec(sql); },
  runAsync: async (sql: string, ...params: (string | number)[]) => {
    nativeDb.prepare(sql).run(...params);
  },
  getFirstAsync: async <T>(sql: string, ...params: (string | number)[]): Promise<T | null> =>
    (nativeDb.prepare(sql).get(...params) as T | undefined) ?? null,
  getAllAsync: async <T>(sql: string, ...params: (string | number)[]): Promise<T[]> =>
    nativeDb.prepare(sql).all(...params) as T[],
} as unknown as SQLite.SQLiteDatabase;

afterEach(() => vi.clearAllMocks());

test('schema initialization and sample saving are idempotent across opens', async () => {
  vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue(adapter);

  const firstOpen = await openWorkoutDatabase();
  expect(await readSampleWorkout(firstOpen)).toBeNull();
  await saveSampleWorkout(firstOpen);
  const firstSaved = await readSampleWorkout(firstOpen);
  expect(firstSaved?.setCount).toBe(1);

  const secondOpen = await openWorkoutDatabase();
  await saveSampleWorkout(secondOpen);
  expect(await readSampleWorkout(secondOpen)).toEqual(firstSaved);
  expect(nativeDb.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get()).toEqual({ count: 2 });
  expect(nativeDb.prepare('SELECT COUNT(*) AS count FROM workout_sets').get()).toEqual({ count: 1 });
});
