export const muscleIds = [
  'chest', 'shoulders', 'biceps', 'triceps', 'lats',
  'quads', 'hamstrings', 'glutes', 'calves', 'lower_back',
] as const;

export type MuscleId = typeof muscleIds[number];

export const muscleNames: Record<MuscleId, string> = {
  chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
  lats: 'Lats and upper back', quads: 'Quads', hamstrings: 'Hamstrings',
  glutes: 'Glutes', calves: 'Calves', lower_back: 'Lower back',
};

export interface ExerciseOption {
  readonly id: string;
  readonly name: string;
  readonly primaryMuscle: MuscleId;
  readonly secondaryMuscles: readonly MuscleId[];
  readonly equipment: string;
  readonly inCurrentRoutine?: boolean;
  readonly savedGymMachine?: boolean;
}

// Original, small discovery sample. This does not claim equipment is available at the user's gym.
export const discoveryExercises: readonly ExerciseOption[] = [
  { id: 'seated-pec-fly', name: 'Seated pec fly', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'Pec fly machine', inCurrentRoutine: true },
  { id: 'dumbbell-bench-press', name: 'Dumbbell bench press', primaryMuscle: 'chest', secondaryMuscles: ['triceps', 'shoulders'], equipment: 'Dumbbells and bench' },
  { id: 'push-up', name: 'Push-up', primaryMuscle: 'chest', secondaryMuscles: ['triceps'], equipment: 'Bodyweight' },
  { id: 'cable-pushdown', name: 'Cable pushdown', primaryMuscle: 'triceps', secondaryMuscles: [], equipment: 'Cable station' },
  { id: 'overhead-triceps-extension', name: 'Overhead triceps extension', primaryMuscle: 'triceps', secondaryMuscles: [], equipment: 'Dumbbell' },
  { id: 'shoulder-press', name: 'Dumbbell shoulder press', primaryMuscle: 'shoulders', secondaryMuscles: ['triceps'], equipment: 'Dumbbells' },
  { id: 'lateral-raise', name: 'Lateral raise', primaryMuscle: 'shoulders', secondaryMuscles: [], equipment: 'Dumbbells' },
  { id: 'dumbbell-curl', name: 'Dumbbell curl', primaryMuscle: 'biceps', secondaryMuscles: [], equipment: 'Dumbbells' },
  { id: 'hammer-curl', name: 'Hammer curl', primaryMuscle: 'biceps', secondaryMuscles: [], equipment: 'Dumbbells' },
  { id: 'lat-pulldown', name: 'Lat pulldown', primaryMuscle: 'lats', secondaryMuscles: ['biceps'], equipment: 'Pulldown machine' },
  { id: 'one-arm-row', name: 'One-arm dumbbell row', primaryMuscle: 'lats', secondaryMuscles: ['biceps'], equipment: 'Dumbbell and bench' },
  { id: 'seated-cable-row', name: 'Seated cable row', primaryMuscle: 'lats', secondaryMuscles: ['biceps'], equipment: 'Cable row station' },
  { id: 'leg-extension', name: 'Leg extension', primaryMuscle: 'quads', secondaryMuscles: [], equipment: 'Leg extension machine' },
  { id: 'goblet-squat', name: 'Goblet squat', primaryMuscle: 'quads', secondaryMuscles: ['glutes'], equipment: 'Dumbbell' },
  { id: 'leg-curl', name: 'Leg curl', primaryMuscle: 'hamstrings', secondaryMuscles: [], equipment: 'Leg curl machine' },
  { id: 'romanian-deadlift', name: 'Romanian deadlift', primaryMuscle: 'hamstrings', secondaryMuscles: ['glutes'], equipment: 'Dumbbells' },
  { id: 'glute-bridge', name: 'Glute bridge', primaryMuscle: 'glutes', secondaryMuscles: ['hamstrings'], equipment: 'Bodyweight' },
  { id: 'calf-raise', name: 'Standing calf raise', primaryMuscle: 'calves', secondaryMuscles: [], equipment: 'Bodyweight or machine' },
];

export function exerciseById(exerciseId: string): ExerciseOption | null {
  return discoveryExercises.find((exercise) => exercise.id === exerciseId) ?? null;
}

export function exerciseOptionsForMuscle(
  muscle: MuscleId,
  exercises: readonly ExerciseOption[] = discoveryExercises,
): ExerciseOption[] {
  return exercises
    .filter((exercise) => exercise.primaryMuscle === muscle || exercise.secondaryMuscles.includes(muscle))
    .sort((a, b) => {
      const priority = (exercise: ExerciseOption) => exercise.inCurrentRoutine ? 0 : exercise.savedGymMachine ? 1 : 2;
      return priority(a) - priority(b) || a.name.localeCompare(b.name);
    });
}
