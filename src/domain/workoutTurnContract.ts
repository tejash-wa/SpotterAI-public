import { z } from 'zod';

import { CoachTurnResponseSchema, WorkoutPhaseSchema } from './contracts.ts';

export const WorkoutTurnContextSchema = z.strictObject({
  exerciseId: z.string().min(1),
  phase: WorkoutPhaseSchema,
  setNumber: z.number().int().nonnegative(),
  totalSets: z.number().int().positive(),
  completedSets: z.number().int().nonnegative(),
  selectedReps: z.number().int().nonnegative(),
  setElapsedSec: z.number().nonnegative().nullable(),
  restRemainingSec: z.number().nonnegative().nullable(),
  predictedSetDurationSec: z.number().nonnegative().nullable(),
  painReported: z.boolean(),
});
export type WorkoutTurnContext = z.infer<typeof WorkoutTurnContextSchema>;

export const WorkoutTurnDecisionSchema = z.strictObject({
  intent: z.enum(['answer', 'start_set', 'complete_set', 'start_rest', 'resume', 'stop_for_pain']),
  answerKind: z.enum(['coaching', 'remaining_sets', 'rest_remaining', 'set_elapsed']),
  response: CoachTurnResponseSchema.extend({ spokenCue: z.string().min(1).max(160) }),
});
export type WorkoutTurnDecision = z.infer<typeof WorkoutTurnDecisionSchema>;

export const WorkoutTurnRequestSchema = z.strictObject({
  transcript: z.string().trim().min(1).max(500),
  context: WorkoutTurnContextSchema,
});
export type WorkoutTurnRequest = z.infer<typeof WorkoutTurnRequestSchema>;

// The first joined form-check path is prepared for seated cable row in the body map.
// Keep unreviewed model technique out of spoken workout turns for that exercise.
export function boundUnreviewedFormAdvice(
  request: WorkoutTurnRequest, decision: WorkoutTurnDecision,
): WorkoutTurnDecision {
  if (request.context.exerciseId === 'seated-pec-fly' || decision.intent !== 'answer' ||
      decision.answerKind !== 'coaching' || decision.response.disposition !== 'coach' ||
      !/\b(form|technique|position|posture|pressure|feel|feeling|activate|engage|pulling)\b/i.test(request.transcript)) {
    return decision;
  }
  return {
    ...decision,
    response: {
      spokenCue: 'Open the body map and tap where this exercise feels off. I can guide a prepared check there.',
      mentalCue: null,
      disposition: 'coach',
      directive: null,
    },
  };
}
