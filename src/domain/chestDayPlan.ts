import type { WorkoutPlan } from '../engine/workoutMachine';

export const chestDayPlan: WorkoutPlan = {
  exerciseId: 'seated-pec-fly',
  restDurationSec: 90,
  sets: [
    { id: 'pec-fly-warmup', setType: 'warmup', targetReps: 12, weightKg: null },
    { id: 'pec-fly-working-1', setType: 'working', targetReps: 10, weightKg: null },
    { id: 'pec-fly-working-2', setType: 'working', targetReps: 10, weightKg: null },
  ],
};
