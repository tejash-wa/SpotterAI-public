import { z } from 'zod';

import { muscleIds } from './exerciseDiscovery.ts';

const MuscleSchema = z.enum(muscleIds);

export const rowCoachingActionIds = [
  'foot_support', 'steady_torso', 'elbow_path', 'controlled_return',
] as const;
export const RowCoachingActionIdSchema = z.enum(rowCoachingActionIds);
export type RowCoachingActionId = z.infer<typeof RowCoachingActionIdSchema>;

export const FormCoachRequestSchema = z.strictObject({
  exerciseId: z.string().min(1),
  exerciseName: z.string().min(1),
  target: MuscleSchema,
  feltRegions: z.array(z.strictObject({
    muscle: MuscleSchema,
    side: z.enum(['left', 'right', 'center']),
    view: z.enum(['front', 'back']),
  })).min(1).max(12),
  userWords: z.string().max(300).optional(),
  previousCue: z.string().max(240).nullable(),
  previousActionId: RowCoachingActionIdSchema.nullable().optional(),
  feedback: z.enum(['first_try', 'still_off']),
  priorOutcomes: z.array(z.strictObject({
    spokenCue: z.string().min(1).max(160),
    mentalCue: z.string().min(1).max(120).nullable().optional(),
    context: z.strictObject({
      equipment: z.string().min(1).max(120),
      setupId: z.string().min(1).max(120).nullable(),
    }).nullable().optional(),
    actionId: RowCoachingActionIdSchema.nullable().optional(),
    outcome: z.enum(['still_off', 'felt_right']),
    concernId: z.string().min(1).optional(),
    sessionId: z.string().min(1).optional(),
    setNumber: z.number().int().positive().optional(),
    sourceId: z.string().min(1).optional(),
    contentVersion: z.string().min(1).optional(),
    modelId: z.string().min(1).nullable().optional(),
    presentedAtMs: z.number().int().nonnegative().optional(),
  })).max(20),
});
export type FormCoachRequest = z.infer<typeof FormCoachRequestSchema>;

export const FormCoachResponseSchema = z.strictObject({
  sourceId: z.literal('ace-seated-row-draft-v1'),
  actionId: RowCoachingActionIdSchema.nullable().optional(),
  possibleChecks: z.array(z.string().min(1).max(120)).min(1).max(3),
  spokenCue: z.string().min(1).max(160),
  mentalCue: z.string().min(1).max(120).nullable(),
  disposition: z.literal('coach'),
  // Present when the cue came from the three-layer chain; older and local cues omit it.
  cueChain: z.strictObject({
    contentVersion: z.string().min(1),
    focusId: z.string().min(1),
    analogy: z.string().min(1).max(90),
    movementReason: z.string().min(1).max(160),
  }).optional(),
});
export type FormCoachResponse = z.infer<typeof FormCoachResponseSchema>;
