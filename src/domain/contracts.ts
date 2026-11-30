import { z } from 'zod';

export const CoachingModeSchema = z.enum([
  'guided',
  'quiet',
  'troubleshoot',
  'challenge',
]);
export type CoachingMode = z.infer<typeof CoachingModeSchema>;

export const WorkoutPhaseSchema = z.enum([
  'idle',
  'briefing',
  'active_set',
  'post_set_checkin',
  'resting',
  'troubleshooting',
  'completed',
]);
export type WorkoutPhase = z.infer<typeof WorkoutPhaseSchema>;

export const SetTypeSchema = z.enum(['warmup', 'working', 'challenge']);
export type SetType = z.infer<typeof SetTypeSchema>;

export const JointOverlayPrimitiveSchema = z.enum([
  'elbow_angle_arc',
  'scapula_pin_arrows',
  'wrist_neutral_line',
  'spine_hinge_axis',
  'force_vector_arrow',
]);

export const JointOverlaySchema = z.object({
  primitive: JointOverlayPrimitiveSchema,
  anchor: z.string().min(1),
  fromState: z.string().min(1),
  toState: z.string().min(1),
  label: z.string().min(1).max(80),
});

export const BiomechanicsDirectiveSchema = z.object({
  exerciseId: z.string().min(1),
  workoutGuideSlug: z.string().min(1).nullable(),
  overloadedMuscles: z.array(z.string().min(1)).max(5),
  targetMuscles: z.array(z.string().min(1)).min(1).max(5),
  jointOverlays: z.array(JointOverlaySchema).max(3),
});

export const CoachTurnResponseSchema = z.object({
  spokenCue: z.string().min(1).max(240),
  mentalCue: z.string().min(1).max(240).nullable(),
  disposition: z.enum(['coach', 'stop_and_consult_trainer']),
  directive: BiomechanicsDirectiveSchema.nullable(),
});
export type CoachTurnResponse = z.infer<typeof CoachTurnResponseSchema>;

export interface CadencePrediction {
  readonly predictedDurationSec: number;
  readonly promptAtElapsedSec: number;
  readonly fatigueAlpha: number;
}

