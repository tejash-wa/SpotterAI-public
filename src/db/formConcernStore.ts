import type { SQLiteDatabase } from 'expo-sqlite';
import { z } from 'zod';

import { FormCoachResponseSchema } from '../domain/formCoachContract';
import { muscleIds } from '../domain/exerciseDiscovery';
import type { FormConcernLoop } from '../domain/formConcernLoop';
import { FormCheckHistoryEventSchema, type FormCheckHistoryEvent } from '../domain/formCheckHistory';

const DraftSchema = z.strictObject({
  version: z.literal(1),
  exerciseId: z.string().min(1).nullable(),
  loop: z.strictObject({
    id: z.string().min(1).optional(),
    stage: z.enum(['selecting', 'checking', 'trying', 'resolved', 'stopped_for_pain']),
    feltRegions: z.array(z.strictObject({
      muscle: z.enum(muscleIds), side: z.enum(['left', 'right', 'center']), view: z.enum(['front', 'back']),
    })).max(12),
    suggestion: FormCoachResponseSchema.nullable(),
    attempts: z.number().int().nonnegative(),
    userWords: z.string().max(300).optional().default(''),
  }),
});

export interface FormConcernDraft {
  readonly exerciseId: string | null;
  readonly loop: FormConcernLoop;
}

async function ensureTable(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('CREATE TABLE IF NOT EXISTS form_concern_drafts (id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, revision INTEGER NOT NULL)');
  await db.execAsync(`CREATE TABLE IF NOT EXISTS form_check_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    session_id TEXT,
    event_json TEXT NOT NULL,
    occurred_at_ms INTEGER NOT NULL
  ); CREATE INDEX IF NOT EXISTS form_check_events_by_concern ON form_check_events (concern_id, id);
  CREATE INDEX IF NOT EXISTS form_check_events_by_exercise ON form_check_events (exercise_id, id)`);
}

export async function loadFormConcernDraft(db: SQLiteDatabase): Promise<FormConcernDraft | null> {
  await ensureTable(db);
  const row = await db.getFirstAsync<{ payload_json: string; revision: number }>(
    'SELECT payload_json, revision FROM form_concern_drafts WHERE id = ?', 'current',
  );
  if (!row) return null;
  try {
    const { version: _version, ...draft } = DraftSchema.parse(JSON.parse(row.payload_json));
    return { ...draft, loop: { ...draft.loop, id: draft.loop.id ?? `legacy-${row.revision}` } };
  } catch {
    return null;
  }
}

export async function saveFormConcernDraft(db: SQLiteDatabase, draft: FormConcernDraft, revision: number): Promise<void> {
  const parsed = DraftSchema.parse({ version: 1, ...draft });
  await ensureTable(db);
  await db.runAsync(
    `INSERT INTO form_concern_drafts (id, payload_json, revision) VALUES ('current', ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, revision = excluded.revision
     WHERE excluded.revision > form_concern_drafts.revision`,
    JSON.stringify(parsed), revision,
  );
}

// A new exercise may start while an earlier form check remains open. Keep one resumable
// draft per exercise instead of silently replacing that report.
export async function switchFormConcernDraft(
  db: SQLiteDatabase, current: FormConcernDraft | null, next: FormConcernDraft,
): Promise<void> {
  await ensureTable(db);
  if (current?.exerciseId && current.loop.feltRegions.length && current.loop.stage !== 'resolved') {
    const parked = DraftSchema.parse({ version: 1, ...current });
    await db.runAsync(
      `INSERT INTO form_concern_drafts (id, payload_json, revision) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, revision = excluded.revision`,
      `parked:${current.exerciseId}:${current.loop.id}`, JSON.stringify(parked), Date.now() * 1000,
    );
  }
  const parsed = DraftSchema.parse({ version: 1, ...next });
  await db.runAsync(
    `INSERT INTO form_concern_drafts (id, payload_json, revision) VALUES ('current', ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json,
       revision = MAX(form_concern_drafts.revision + 1, excluded.revision)`,
    JSON.stringify(parsed), Date.now() * 1000,
  );
  if (next.exerciseId) {
    await db.runAsync('DELETE FROM form_concern_drafts WHERE id IN (?, ?)',
      `parked:${next.exerciseId}:${next.loop.id}`, `parked:${next.exerciseId}`);
  }
}

export async function loadParkedFormConcernDrafts(db: SQLiteDatabase): Promise<FormConcernDraft[]> {
  await ensureTable(db);
  const rows = await db.getAllAsync<{ payload_json: string; revision: number }>(
    "SELECT payload_json, revision FROM form_concern_drafts WHERE id LIKE 'parked:%' ORDER BY revision DESC",
  );
  return rows.flatMap((row) => {
    try {
      const { version: _version, ...draft } = DraftSchema.parse(JSON.parse(row.payload_json));
      return [{ ...draft, loop: { ...draft.loop, id: draft.loop.id ?? `legacy-${row.revision}` } }];
    } catch { return []; }
  });
}

export async function appendFormCheckEvent(db: SQLiteDatabase, input: FormCheckHistoryEvent): Promise<void> {
  const event = FormCheckHistoryEventSchema.parse(input);
  await ensureTable(db);
  await db.runAsync(
    'INSERT INTO form_check_events (concern_id, exercise_id, session_id, event_json, occurred_at_ms) VALUES (?, ?, ?, ?, ?)',
    event.concernId, event.exerciseId, event.sessionId, JSON.stringify(event), event.atMs,
  );
}

export async function readFormCheckEvents(db: SQLiteDatabase, concernId: string): Promise<FormCheckHistoryEvent[]> {
  await ensureTable(db);
  const rows = await db.getAllAsync<{ event_json: string }>(
    'SELECT event_json FROM form_check_events WHERE concern_id = ? ORDER BY id', concernId,
  );
  return rows.map((row) => FormCheckHistoryEventSchema.parse(JSON.parse(row.event_json)));
}

export async function readRecentFormCheckEventsForExercise(
  db: SQLiteDatabase, exerciseId: string, limit = 100,
): Promise<FormCheckHistoryEvent[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('history limit must be between 1 and 500');
  await ensureTable(db);
  const rows = await db.getAllAsync<{ event_json: string }>(
    'SELECT event_json FROM form_check_events WHERE exercise_id = ? ORDER BY id DESC LIMIT ?', exerciseId, limit,
  );
  return rows.reverse().map((row) => FormCheckHistoryEventSchema.parse(JSON.parse(row.event_json)));
}
