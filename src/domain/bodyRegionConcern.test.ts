import { describe, expect, it } from 'vitest';

import { concernForExercise, labelFeltRegion, toggleFeltRegion } from './bodyRegionConcern';

describe('body-region concern selection', () => {
  it('starts with the active exercise target and no felt regions', () => {
    expect(concernForExercise({ id: 'seated-pec-fly', name: 'Seated pec fly', target: 'chest' })).toEqual({
      exerciseId: 'seated-pec-fly',
      exerciseName: 'Seated pec fly',
      target: 'chest',
      feltRegions: [],
    });
  });

  it('keeps two distinct left-side reports and toggles either one off', () => {
    const triceps = { muscle: 'triceps' as const, side: 'left' as const, view: 'back' as const };
    const shoulder = { muscle: 'shoulders' as const, side: 'left' as const, view: 'back' as const };
    const both = toggleFeltRegion(toggleFeltRegion([], triceps), shoulder);
    expect(both).toEqual([triceps, shoulder]);
    expect(both.map(labelFeltRegion)).toEqual(['Left triceps (back)', 'Left shoulder (back)']);
    expect(toggleFeltRegion(both, triceps)).toEqual([shoulder]);
  });

  it('distinguishes left and right on the same muscle', () => {
    const left = { muscle: 'triceps' as const, side: 'left' as const, view: 'back' as const };
    const right = { ...left, side: 'right' as const };
    expect(toggleFeltRegion(toggleFeltRegion([], left), right)).toEqual([left, right]);
  });
});
