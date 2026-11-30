import type { AreaId, RegionId, SetLog, UserMemory } from './contract.ts';

// Pure memory updates (SPT-43). Every function returns a new object; inputs are never mutated.

export function recordBelief(memory: UserMemory, exerciseId: string, faultId: string, answer: 'confirmed' | 'ruledOut', now: number): UserMemory {
  const forExercise = memory.faultBeliefs[exerciseId] ?? {};
  const prev = forExercise[faultId] ?? { confirmed: 0, ruledOut: 0, lastAt: now };
  const next = { ...prev, [answer]: prev[answer] + 1, lastAt: now };
  return { ...memory, faultBeliefs: { ...memory.faultBeliefs, [exerciseId]: { ...forExercise, [faultId]: next } } };
}

export function setHelpfulFix(memory: UserMemory, exerciseId: string, faultId: string, now: number): UserMemory {
  return { ...memory, helpfulFix: { ...memory.helpfulFix, [exerciseId]: { faultId, at: now } } };
}

/** Forget a remembered fix when the same fix was tried again and the set still went off. */
export function dropHelpfulFix(memory: UserMemory, exerciseId: string, faultId: string): UserMemory {
  if (memory.helpfulFix[exerciseId]?.faultId !== faultId) return memory;
  const helpfulFix = { ...memory.helpfulFix };
  delete helpfulFix[exerciseId];
  return { ...memory, helpfulFix };
}

export function ensureSession(memory: UserMemory, id: string, area: AreaId, now: number): UserMemory {
  if (memory.sessions.some((session) => session.id === id)) return memory;
  return { ...memory, sessions: [...memory.sessions, { id, area, startedAt: now, endedAt: null }] };
}

export function endSession(memory: UserMemory, id: string, now: number): UserMemory {
  if (!memory.sessions.some((session) => session.id === id && session.endedAt === null)) return memory;
  return { ...memory, sessions: memory.sessions.map((session) => (session.id === id ? { ...session, endedAt: now } : session)) };
}

export interface SetKey { readonly sessionId: string; readonly exerciseId: string; readonly setNumber: number }

const sameKey = (log: SetLog, key: SetKey) =>
  log.sessionId === key.sessionId && log.exerciseId === key.exerciseId && log.setNumber === key.setNumber;

export function findSet(memory: UserMemory, key: SetKey): SetLog | null {
  return memory.sets.find((log) => sameKey(log, key)) ?? null;
}

export interface SetPatch {
  readonly weightKg?: number | null;
  readonly reps?: number | null;
  readonly feltRegions?: readonly RegionId[];
  readonly faultId?: string | null;
  readonly outcome?: SetLog['outcome'];
}

/** Insert or update one set row. A new row carries the previous set's weight in the same session. */
export function upsertSet(memory: UserMemory, key: SetKey, patch: SetPatch, now: number): UserMemory {
  const existing = findSet(memory, key);
  if (existing) {
    const merged: SetLog = {
      ...existing,
      weightKg: patch.weightKg !== undefined && patch.weightKg !== null ? patch.weightKg : existing.weightKg,
      reps: patch.reps !== undefined && patch.reps !== null ? patch.reps : existing.reps,
      feltRegions: patch.feltRegions && patch.feltRegions.length > 0 ? [...patch.feltRegions] : existing.feltRegions,
      faultId: patch.faultId !== undefined ? patch.faultId : existing.faultId,
      outcome: patch.outcome ?? existing.outcome,
    };
    return { ...memory, sets: memory.sets.map((log) => (sameKey(log, key) ? merged : log)) };
  }
  const previous = [...memory.sets].reverse().find((log) =>
    log.sessionId === key.sessionId && log.exerciseId === key.exerciseId && log.setNumber < key.setNumber && log.weightKg !== null);
  const created: SetLog = {
    ...key,
    weightKg: patch.weightKg ?? previous?.weightKg ?? null,
    reps: patch.reps ?? null,
    feltRegions: [...(patch.feltRegions ?? [])],
    faultId: patch.faultId ?? null,
    outcome: patch.outcome ?? 'unknown',
    at: now,
  };
  return { ...memory, sets: [...memory.sets, created] };
}
