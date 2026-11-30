// LLM fallback for open questions (SPT-47): `/api/coach` route `workout-turn`.
// The request and reply are validated against the shared workout-turn schemas.
import { packById, type CoachPhase, type CoachState, type UserMemory } from '../../../src/brain/index.ts';
import { WorkoutPhaseSchema } from '../../../src/domain/contracts.ts';
import { WorkoutTurnDecisionSchema, WorkoutTurnRequestSchema, type WorkoutTurnRequest } from '../../../src/domain/workoutTurnContract.ts';
import type { LlmClient } from './ports.ts';

type WorkoutPhase = ReturnType<typeof WorkoutPhaseSchema.parse>;

const phaseMap: Record<CoachPhase, WorkoutPhase> = {
  idle: 'idle', briefing: 'briefing', in_set: 'active_set', post_set: 'post_set_checkin',
  awaiting_probe: 'troubleshooting', awaiting_feel_check: 'post_set_checkin', stopped: 'troubleshooting', ended: 'completed',
};

export function workoutTurnRequest(text: string, state: CoachState, memory: UserMemory): WorkoutTurnRequest {
  const exerciseId = state.exerciseId ?? 'seated-pec-fly';
  const pack = packById(exerciseId);
  const totalSets = pack?.loading.sets ?? 3;
  const completedSets = memory.sets.filter((set) => set.sessionId === state.sessionId && set.exerciseId === exerciseId).length;
  return WorkoutTurnRequestSchema.parse({
    transcript: text.slice(0, 500),
    context: {
      exerciseId,
      phase: phaseMap[state.phase],
      setNumber: Math.min(Math.max(state.setNumber, 1), totalSets),
      totalSets,
      completedSets: Math.min(completedSets, totalSets),
      selectedReps: 0,
      setElapsedSec: null,
      restRemainingSec: null,
      predictedSetDurationSec: null,
      painReported: state.phase === 'stopped',
    },
  });
}

export function createCoachClient(endpoint = '/api/coach'): LlmClient {
  return {
    async ask(text, state, memory, signal) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ route: 'workout-turn', request: workoutTurnRequest(text, state, memory) }),
        });
        if (!response.ok) return null;
        const payload = await response.json() as { decision?: unknown };
        const decision = WorkoutTurnDecisionSchema.safeParse(payload.decision);
        return decision.success ? { spokenCue: decision.data.response.spokenCue } : null;
      } catch { return null; }
    },
  };
}
