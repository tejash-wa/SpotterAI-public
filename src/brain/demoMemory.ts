import { UserMemorySchema, type UserMemory } from './contract.ts';

const day = 24 * 60 * 60 * 1000;

/**
 * Seeded history for the demo: last chest day (three days ago), the pec fly was
 * felt in the back of the shoulder on sets 2 and 3, and the cause was not found.
 * The app loads this only when the user chooses "Load demo history".
 */
export function demoMemory(now: number): UserMemory {
  const startedAt = now - 3 * day;
  const sessionId = 'demo-chest-1';
  const set = (setNumber: number, outcome: 'target' | 'off', felt: 'chest.middle' | 'shoulders.rear') => ({
    sessionId, exerciseId: 'seated-pec-fly', setNumber, weightKg: 30, reps: 10,
    feltRegions: [felt], faultId: null, outcome, at: startedAt + setNumber * 4 * 60 * 1000,
  });
  return UserMemorySchema.parse({
    version: 1,
    sessions: [{ id: sessionId, area: 'chest', startedAt, endedAt: startedAt + 45 * 60 * 1000 }],
    sets: [set(1, 'target', 'chest.middle'), set(2, 'off', 'shoulders.rear'), set(3, 'off', 'shoulders.rear')],
    faultBeliefs: {},
    helpfulFix: {},
  });
}
