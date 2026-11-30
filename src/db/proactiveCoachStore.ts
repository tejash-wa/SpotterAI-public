import type { SQLiteDatabase } from 'expo-sqlite';

import { ProactiveCoachDecisionSchema, type ProactiveCoachDecision } from '../domain/proactiveCoach';

async function ensureTable(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`CREATE TABLE IF NOT EXISTS proactive_coach_opportunities (
    session_id TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    requested_at_ms INTEGER NOT NULL,
    decision_json TEXT,
    model_id TEXT,
    request_ms REAL,
    delivered_at_ms INTEGER,
    PRIMARY KEY (session_id, set_number)
  )`);
}

export async function claimProactiveOpportunity(db: SQLiteDatabase, sessionId: string, setNumber: number): Promise<boolean> {
  if (!sessionId || !Number.isInteger(setNumber) || setNumber < 1) throw new Error('Invalid proactive opportunity key.');
  await ensureTable(db);
  const result = await db.runAsync(
    'INSERT OR IGNORE INTO proactive_coach_opportunities (session_id, set_number, requested_at_ms) VALUES (?, ?, ?)',
    sessionId, setNumber, Date.now(),
  );
  return result.changes === 1;
}

export async function saveProactiveDecision(
  db: SQLiteDatabase, sessionId: string, setNumber: number,
  decision: ProactiveCoachDecision, modelId: string, requestMs: number,
): Promise<void> {
  const valid = ProactiveCoachDecisionSchema.parse(decision);
  await ensureTable(db);
  await db.runAsync(
    `UPDATE proactive_coach_opportunities SET decision_json = ?, model_id = ?, request_ms = ?
     WHERE session_id = ? AND set_number = ? AND decision_json IS NULL`,
    JSON.stringify(valid), modelId, requestMs, sessionId, setNumber,
  );
}

export async function takeProactiveCue(
  db: SQLiteDatabase, sessionId: string, setNumber: number,
): Promise<ProactiveCoachDecision | null> {
  await ensureTable(db);
  const row = await db.getFirstAsync<{ decision_json: string }>(
    `SELECT decision_json FROM proactive_coach_opportunities
     WHERE session_id = ? AND set_number = ? AND decision_json IS NOT NULL AND delivered_at_ms IS NULL`,
    sessionId, setNumber,
  );
  if (!row) return null;
  const decision = ProactiveCoachDecisionSchema.parse(JSON.parse(row.decision_json));
  const result = await db.runAsync(
    `UPDATE proactive_coach_opportunities SET delivered_at_ms = ?
     WHERE session_id = ? AND set_number = ? AND delivered_at_ms IS NULL`,
    Date.now(), sessionId, setNumber,
  );
  return result.changes === 1 ? decision : null;
}
