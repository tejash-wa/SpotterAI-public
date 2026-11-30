import { z } from 'zod';

import { SetTypeSchema } from './contracts';
import { chestDayPlan } from './chestDayPlan';
import type { WorkoutPlan } from '../engine/workoutMachine';

export const WorkoutPlanSnapshotSchema = z.strictObject({
  exerciseId: z.string().min(1),
  restDurationSec: z.number().nonnegative(),
  sets: z.array(z.strictObject({
    id: z.string().min(1),
    setType: SetTypeSchema,
    targetReps: z.number().int().positive(),
    weightKg: z.number().nonnegative().nullable(),
    tempoHoldSec: z.number().nonnegative().optional(),
  })).min(1),
});

export const seatedRowPlan: WorkoutPlan = {
  exerciseId: 'seated-cable-row',
  restDurationSec: 90,
  sets: [
    { id: 'row-warmup', setType: 'warmup', targetReps: 12, weightKg: null },
    { id: 'row-working-1', setType: 'working', targetReps: 10, weightKg: null },
    { id: 'row-working-2', setType: 'working', targetReps: 10, weightKg: null },
  ],
};

export function planForExercise(exerciseId: string): WorkoutPlan | null {
  if (exerciseId === chestDayPlan.exerciseId) return chestDayPlan;
  if (exerciseId === seatedRowPlan.exerciseId) return seatedRowPlan;
  return null;
}
