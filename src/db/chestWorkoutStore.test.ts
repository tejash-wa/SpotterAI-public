import { DatabaseSync } from 'node:sqlite';

import * as SQLite from 'expo-sqlite';
import { expect, test, vi } from 'vitest';

import { getRestRemainingSec } from '../engine/workoutMachine';
import {
  createChestWorkout,
  createExerciseWorkout,
  loadLatestChestWorkout,
  readWorkoutEventTrail,
  recordWorkoutEvent,
} from './chestWorkoutStore';
import { openWorkoutDatabase } from './workoutStore';

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn() }));

test('legacy chest and explicitly selected row plans replay with their own set outcomes', async () => {
  const nativeDb = new DatabaseSync(':memory:');
  const params = (values: unknown[]) => values as (string | number | null)[];
  const adapter = {
    execAsync: async (sql: string) => { nativeDb.exec(sql); },
    runAsync: async (sql: string, ...values: unknown[]) => {
      const result = nativeDb.prepare(sql).run(...params(values));
      return { lastInsertRowId: Number(result.lastInsertRowid) };
    },
    getFirstAsync: async <T>(sql: string, ...values: unknown[]): Promise<T | null> =>
      (nativeDb.prepare(sql).get(...params(values)) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...values: unknown[]): Promise<T[]> =>
      nativeDb.prepare(sql).all(...params(values)) as T[],
    withExclusiveTransactionAsync: async (task: (db: unknown) => Promise<void>) => {
      nativeDb.exec('BEGIN IMMEDIATE');
      try {
        await task(adapter);
        nativeDb.exec('COMMIT');
      } catch (error) {
        nativeDb.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as SQLite.SQLiteDatabase;
  vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue(adapter);

  const db = await openWorkoutDatabase();
  let workout = createChestWorkout('chest-test-1');
  workout = await recordWorkoutEvent(db, workout, { type: 'START_BRIEFING', atMs: 1_000 }, 1_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'START_SET', atMs: 2_000 }, 2_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'COMPLETE_SET', atMs: 38_000, reps: 12 }, 38_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'START_REST', atMs: 39_000 }, 39_000);
  expect(getRestRemainingSec(workout.state, 100_000)).toBe(29);

  const reopened = await openWorkoutDatabase();
  const loaded = await loadLatestChestWorkout(reopened);
  expect(loaded?.state).toEqual(workout.state);
  expect(nativeDb.prepare('SELECT set_type, reps, outcome FROM workout_sets').get()).toEqual({
    set_type: 'warmup', reps: 12, outcome: 'completed',
  });
  expect(await readWorkoutEventTrail(db, workout.sessionId)).toHaveLength(4);
  expect((await readWorkoutEventTrail(db, workout.sessionId))[0]?.write_duration_ms).toBeTypeOf('number');

  const same = await recordWorkoutEvent(db, workout, { type: 'COMPLETE_SET', atMs: 40_000, reps: 12 }, 40_000);
  expect(same).toBe(workout);
  expect(await readWorkoutEventTrail(db, workout.sessionId)).toHaveLength(4);

  workout = await recordWorkoutEvent(db, workout, { type: 'REST_COMPLETE', atMs: 129_000 }, 129_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'START_SET', atMs: 130_000 }, 130_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'PAIN_REPORTED', atMs: 140_000 }, 140_000);
  workout = await recordWorkoutEvent(db, workout, { type: 'FINISH_WORKOUT', atMs: 141_000 }, 141_000);
  expect(workout.state.phase).toBe('completed');
  expect(workout.state.painReported).toBe(true);
  expect(nativeDb.prepare("SELECT outcome FROM workout_sets WHERE set_number = 2").get()).toEqual({
    outcome: 'stopped_for_pain',
  });
  expect((await loadLatestChestWorkout(db))?.state).toEqual(workout.state);
  expect(nativeDb.prepare('SELECT completed_at FROM workout_sessions').get()).toEqual({
    completed_at: new Date(141_000).toISOString(),
  });
  nativeDb.prepare("DELETE FROM workout_session_plans WHERE session_id = 'chest-test-1'").run();
  expect((await loadLatestChestWorkout(db))?.state).toEqual(workout.state);
  expect(() => createExerciseWorkout('workout-unsupported', 'hammer-curl')).toThrow('No workout plan');
  let row = createExerciseWorkout('workout-row-1', 'seated-cable-row');
  row = await recordWorkoutEvent(db, row, { type: 'START_BRIEFING', atMs: 200_000 }, 200_000);
  row = await recordWorkoutEvent(db, row, { type: 'START_SET', atMs: 201_000 }, 201_000);
  row = await recordWorkoutEvent(db, row, { type: 'COMPLETE_SET', atMs: 230_000, reps: 11 }, 230_000);
  const rowRestored = await loadLatestChestWorkout(await openWorkoutDatabase());
  expect(rowRestored?.sessionId).toBe('workout-row-1');
  expect(rowRestored?.state).toEqual(row.state);
  expect(rowRestored?.state.plan.exerciseId).toBe('seated-cable-row');
  expect(nativeDb.prepare("SELECT exercise_id, reps FROM workout_sets WHERE session_id = 'workout-row-1'").get())
    .toEqual({ exercise_id: 'seated-cable-row', reps: 11 });
  expect(nativeDb.prepare("SELECT plan_json FROM workout_session_plans WHERE session_id = 'workout-row-1'").get())
    .not.toBeNull();
  nativeDb.close();
});
