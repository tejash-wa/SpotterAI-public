import { describe, expect, it } from 'vitest';

import { exerciseOptionsForMuscle, type ExerciseOption } from './exerciseDiscovery';

describe('exercise discovery', () => {
  it('shows matching exercises with the current routine before saved machines and other options', () => {
    const options: ExerciseOption[] = [
      { id: 'other', name: 'A option', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'Bodyweight' },
      { id: 'saved', name: 'Z machine', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'Machine', savedGymMachine: true },
      { id: 'routine', name: 'Current exercise', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'Machine', inCurrentRoutine: true },
      { id: 'unrelated', name: 'Curl', primaryMuscle: 'biceps', secondaryMuscles: [], equipment: 'Dumbbell' },
    ];
    expect(exerciseOptionsForMuscle('chest', options).map((option) => option.id)).toEqual(['routine', 'saved', 'other']);
  });

  it('includes relevant secondary-muscle exercises without changing their primary target', () => {
    const options = exerciseOptionsForMuscle('triceps');
    expect(options.some((option) => option.id === 'dumbbell-bench-press' && option.primaryMuscle === 'chest')).toBe(true);
    expect(options.every((option) => option.primaryMuscle === 'triceps' || option.secondaryMuscles.includes('triceps'))).toBe(true);
  });
});
