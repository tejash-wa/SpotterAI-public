import { DatabaseSync } from 'node:sqlite';

import type { SQLiteDatabase } from 'expo-sqlite';
import { expect, test } from 'vitest';

import { appendFormCheckEvent, loadFormConcernDraft, loadParkedFormConcernDrafts, readFormCheckEvents, readRecentFormCheckEventsForExercise, saveFormConcernDraft, switchFormConcernDraft } from './formConcernStore';
import { summarizeFormCheckAttempts } from '../domain/formCheckHistory';

test('an unresolved form check survives reopen and an old write cannot replace it', async () => {
  const native = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => { native.exec(sql); },
    runAsync: async (sql: string, ...args: unknown[]) => { native.prepare(sql).run(...args as (string | number | null)[]); },
    getFirstAsync: async <T>(sql: string, ...args: unknown[]): Promise<T | null> =>
      (native.prepare(sql).get(...args as (string | number | null)[]) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
      native.prepare(sql).all(...args as (string | number | null)[]) as T[],
  } as unknown as SQLiteDatabase;
  const draft = {
    exerciseId: 'seated-cable-row',
    loop: {
      id: 'check-test',
      stage: 'trying' as const,
      feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
      suggestion: { sourceId: 'ace-seated-row-draft-v1' as const, possibleChecks: ['Check your seated position.'], spokenCue: 'Try one controlled row.', mentalCue: 'Lead with the elbows.', disposition: 'coach' as const },
      attempts: 1,
      userWords: 'My lower back is doing the work.',
    },
  };
  await saveFormConcernDraft(db, draft, 2);
  await saveFormConcernDraft(db, { ...draft, loop: { ...draft.loop, stage: 'resolved' } }, 1);
  expect(await loadFormConcernDraft(db)).toEqual(draft);
  const base = { concernId: 'check-test', exerciseId: 'seated-cable-row', sessionId: null, setNumber: null };
  await appendFormCheckEvent(db, { ...base, kind: 'reported', target: 'lats', feltRegions: draft.loop.feltRegions, atMs: 100 });
  await appendFormCheckEvent(db, { ...base, kind: 'cue_presented', attemptNumber: 1, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Keep your torso steady.', atMs: 110 });
  await appendFormCheckEvent(db, { ...base, kind: 'feedback', attemptNumber: 1, outcome: 'still_off', atMs: 120 });
  await appendFormCheckEvent(db, { ...base, kind: 'cue_presented', attemptNumber: 2, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Plant your feet.', atMs: 130 });
  await appendFormCheckEvent(db, { ...base, kind: 'feedback', attemptNumber: 2, outcome: 'felt_right', atMs: 140 });
  const restoredEvents = await readFormCheckEvents(db, 'check-test');
  expect(restoredEvents.map((event) => event.kind === 'feedback' ? event.outcome : event.kind))
    .toEqual(['reported', 'cue_presented', 'still_off', 'cue_presented', 'felt_right']);
  // Rows written before origin, contentVersion, and modelId were introduced remain
  // readable and gain conservative derived provenance in the memory view.
  expect(summarizeFormCheckAttempts(restoredEvents)[0]).toMatchObject({
    origin: 'exploratory', sourceId: 'ace-seated-row-draft-v1',
    contentVersion: 'ace-seated-row-draft-v1', modelId: null, mentalCue: null, context: null,
  });
  await appendFormCheckEvent(db, { ...base, concernId: 'different-check', exerciseId: 'seated-pec-fly', kind: 'reported', target: 'chest', feltRegions: [], atMs: 150 });
  expect((await readRecentFormCheckEventsForExercise(db, 'seated-cable-row', 2)).map((event) => event.kind))
    .toEqual(['cue_presented', 'feedback']);
  const { id: _id, userWords: _userWords, ...legacyLoop } = draft.loop;
  native.prepare('UPDATE form_concern_drafts SET payload_json = ? WHERE id = ?')
    .run(JSON.stringify({ version: 1, exerciseId: draft.exerciseId, loop: legacyLoop }), 'current');
  const migrated = await loadFormConcernDraft(db);
  expect(migrated?.loop).toMatchObject({ id: 'legacy-2', stage: 'trying', feltRegions: draft.loop.feltRegions, userWords: '' });
  native.close();
});

test('starting a new exercise parks an open report and can restore it later', async () => {
  const native = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => { native.exec(sql); },
    runAsync: async (sql: string, ...args: unknown[]) => { native.prepare(sql).run(...args as (string | number | null)[]); },
    getFirstAsync: async <T>(sql: string, ...args: unknown[]): Promise<T | null> =>
      (native.prepare(sql).get(...args as (string | number | null)[]) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
      native.prepare(sql).all(...args as (string | number | null)[]) as T[],
  } as unknown as SQLiteDatabase;
  const row = {
    exerciseId: 'seated-cable-row',
    loop: { id: 'row-report', stage: 'selecting' as const,
      feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
      suggestion: null, attempts: 0, userWords: '' },
  };
  const fly = { exerciseId: 'seated-pec-fly', loop: { id: 'fly-report', stage: 'selecting' as const,
    feltRegions: [], suggestion: null, attempts: 0, userWords: '' } };
  await saveFormConcernDraft(db, row, 1);
  await switchFormConcernDraft(db, row, fly);
  expect(await loadFormConcernDraft(db)).toEqual(fly);
  expect(await loadParkedFormConcernDrafts(db)).toEqual([row]);
  await switchFormConcernDraft(db, fly, row);
  expect(await loadFormConcernDraft(db)).toEqual(row);
  expect(await loadParkedFormConcernDrafts(db)).toEqual([]);
  native.close();
});

test('a new set can park and later restore an older report for the same exercise', async () => {
  const native = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => { native.exec(sql); },
    runAsync: async (sql: string, ...args: unknown[]) => { native.prepare(sql).run(...args as (string | number | null)[]); },
    getFirstAsync: async <T>(sql: string, ...args: unknown[]): Promise<T | null> =>
      (native.prepare(sql).get(...args as (string | number | null)[]) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...args: unknown[]): Promise<T[]> =>
      native.prepare(sql).all(...args as (string | number | null)[]) as T[],
  } as unknown as SQLiteDatabase;
  const older = { exerciseId: 'seated-pec-fly', loop: { id: 'older-fly-report', stage: 'selecting' as const,
    feltRegions: [{ muscle: 'triceps' as const, side: 'left' as const, view: 'back' as const }],
    suggestion: null, attempts: 0, userWords: 'Left triceps' } };
  const current = { exerciseId: 'seated-pec-fly', loop: { id: 'current-fly-report', stage: 'selecting' as const,
    feltRegions: [], suggestion: null, attempts: 0, userWords: '' } };
  await saveFormConcernDraft(db, older, 1);
  await switchFormConcernDraft(db, older, current);
  expect(await loadFormConcernDraft(db)).toEqual(current);
  expect(await loadParkedFormConcernDrafts(db)).toEqual([older]);
  await switchFormConcernDraft(db, current, older);
  expect(await loadFormConcernDraft(db)).toEqual(older);
  expect(await loadParkedFormConcernDrafts(db)).toEqual([]);
  native.close();
});
