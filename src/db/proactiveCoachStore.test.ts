import { DatabaseSync } from 'node:sqlite';

import type { SQLiteDatabase } from 'expo-sqlite';
import { expect, test } from 'vitest';

import { claimProactiveOpportunity, saveProactiveDecision, takeProactiveCue } from './proactiveCoachStore';

test('a prepared cue can be claimed and delivered only once across reopen', async () => {
  const native = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => { native.exec(sql); },
    runAsync: async (sql: string, ...args: unknown[]) => {
      const result = native.prepare(sql).run(...args as (string | number | null)[]);
      return { changes: Number(result.changes) };
    },
    getFirstAsync: async <T>(sql: string, ...args: unknown[]): Promise<T | null> =>
      (native.prepare(sql).get(...args as (string | number | null)[]) as T | undefined) ?? null,
  } as unknown as SQLiteDatabase;
  expect(await claimProactiveOpportunity(db, 'workout-row-1', 2)).toBe(true);
  expect(await claimProactiveOpportunity(db, 'workout-row-1', 2)).toBe(false);
  const decision = { speak: true, sourceId: 'ace-seated-row-draft-v1' as const,
    actionId: 'elbow_path' as const, spokenCue: 'Draw your elbows beside your ribs.',
    reason: 'useful_next_set' as const };
  await saveProactiveDecision(db, 'workout-row-1', 2, decision, 'candidate', 350);
  expect(await takeProactiveCue(db, 'workout-row-1', 2)).toEqual(decision);
  expect(await takeProactiveCue(db, 'workout-row-1', 2)).toBeNull();
  native.close();
});
