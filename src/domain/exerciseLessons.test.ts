import { describe, expect, it } from 'vitest';

import { exerciseById } from './exerciseDiscovery';
import { lessonForExercise } from './exerciseLessons';

describe('exercise lessons', () => {
  it('keeps the selected exercise identity through its prepared lesson', () => {
    const exercise = exerciseById('seated-pec-fly');
    const lesson = lessonForExercise('seated-pec-fly');

    expect(exercise?.id).toBe('seated-pec-fly');
    expect(lesson?.exerciseId).toBe(exercise?.id);
    expect(lesson?.visual).toBe('pec-fly-storyboard-v1');
  });

  it('returns explicit missing states for unknown exercises and exercises without lessons', () => {
    expect(exerciseById('unknown')).toBeNull();
    expect(lessonForExercise('dumbbell-bench-press')).toBeNull();
  });
});
