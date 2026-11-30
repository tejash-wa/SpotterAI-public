import { z } from 'zod';

import type { WorkoutState } from '../engine/workoutMachine';
import { muscleIds } from './exerciseDiscovery.ts';
import type { FormCheckAttemptSummary } from './formCheckHistory.ts';
import { RowCoachingActionIdSchema, type RowCoachingActionId } from './formCoachContract.ts';
import { seatedRowReference } from './formCoachModel.ts';

const FeltRegionSchema = z.strictObject({
  muscle: z.enum(muscleIds), side: z.enum(['left', 'right', 'center']), view: z.enum(['front', 'back']),
});

export const ProactiveCoachRequestSchema = z.strictObject({
  exerciseId: z.literal('seated-cable-row'),
  upcomingSetNumber: z.number().int().positive(),
  totalSets: z.number().int().positive(),
  lastOutcome: z.strictObject({
    actionId: RowCoachingActionIdSchema.nullable(),
    spokenCue: z.string().min(1).max(160),
    outcome: z.enum(['still_off', 'felt_right']),
    feltRegions: z.array(FeltRegionSchema).min(1).max(12),
  }),
  eligibleActions: z.array(RowCoachingActionIdSchema).min(1).max(4),
});
export type ProactiveCoachRequest = z.infer<typeof ProactiveCoachRequestSchema>;

export const ProactiveCoachDecisionSchema = z.strictObject({
  speak: z.boolean(),
  sourceId: z.literal('ace-seated-row-draft-v1').nullable(),
  actionId: RowCoachingActionIdSchema.nullable(),
  spokenCue: z.string().min(1).max(160).nullable(),
  reason: z.enum(['useful_next_set', 'reinforcement', 'no_new_action', 'uncertain']),
});
export type ProactiveCoachDecision = z.infer<typeof ProactiveCoachDecisionSchema>;

export function proactiveOpportunity(
  state: WorkoutState, sessionId: string, attempts: readonly FormCheckAttemptSummary[],
): ProactiveCoachRequest | null {
  if (!sessionId || state.plan.exerciseId !== 'seated-cable-row' || state.phase !== 'resting' || state.painReported) return null;
  const last = [...attempts].reverse().find((attempt) =>
    attempt.exerciseId === state.plan.exerciseId && attempt.origin === 'performed_set' && attempt.sessionId === sessionId &&
    attempt.setNumber === state.nextSetIndex &&
    attempt.feltRegions.length === 1 && attempt.feltRegions[0]?.muscle === 'lower_back');
  // A fresh cue already offered after "still off" is awaiting feedback. A later
  // dismissal or pain report also supersedes any earlier coaching outcome.
  if (!last || (last.outcome !== 'still_off' && last.outcome !== 'felt_right')) return null;
  const failedActions = new Set(attempts.filter((attempt) =>
    attempt.exerciseId === state.plan.exerciseId && attempt.origin === 'performed_set' && attempt.sessionId !== null &&
    attempt.outcome === 'still_off' && attempt.actionId).map((attempt) => attempt.actionId));
  const eligibleActions = (Object.keys(seatedRowReference.actions) as RowCoachingActionId[])
    .filter((actionId) => !failedActions.has(actionId));
  if (!eligibleActions.length) return null;
  return ProactiveCoachRequestSchema.parse({
    exerciseId: 'seated-cable-row', upcomingSetNumber: state.nextSetIndex + 1,
    totalSets: state.plan.sets.length,
    lastOutcome: { actionId: last.actionId ?? null, spokenCue: last.spokenCue,
      outcome: last.outcome, feltRegions: last.feltRegions },
    eligibleActions,
  });
}

export function validateProactiveDecision(input: ProactiveCoachRequest, output: unknown): ProactiveCoachDecision {
  const request = ProactiveCoachRequestSchema.parse(input);
  const decision = ProactiveCoachDecisionSchema.parse(output);
  if (!decision.speak) {
    if (decision.actionId !== null || decision.spokenCue !== null || decision.sourceId !== null) {
      throw new Error('Silent decision must not contain a cue.');
    }
    return decision;
  }
  if (decision.sourceId !== seatedRowReference.sourceId || !decision.actionId ||
      !request.eligibleActions.includes(decision.actionId) || !decision.spokenCue) {
    throw new Error('Proactive cue is not grounded in an eligible action.');
  }
  if (decision.spokenCue.trim().split(/\s+/).length > 22) throw new Error('Proactive cue is too long.');
  if (request.lastOutcome.outcome === 'still_off' && decision.actionId === request.lastOutcome.actionId) {
    throw new Error('Proactive cue repeats a failed action.');
  }
  return decision;
}
