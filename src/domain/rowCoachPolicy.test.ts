import { expect, test } from 'vitest';

import { eligibleRowActions } from './rowCoachPolicy';

const request = {
  exerciseId: 'seated-cable-row', exerciseName: 'Seated cable row', target: 'lats' as const,
  feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
  previousCue: null, previousActionId: null, feedback: 'first_try' as const, priorOutcomes: [],
};

test('one still-off keeps an action open for a new analogy; a second suppresses it however it is worded', () => {
  expect(eligibleRowActions({
    ...request, feedback: 'still_off', previousCue: 'Keep your torso still.', previousActionId: 'steady_torso',
    priorOutcomes: [{ spokenCue: 'Avoid rocking backward.', actionId: 'foot_support', outcome: 'still_off' }],
  })).toEqual(['foot_support', 'steady_torso', 'elbow_path', 'controlled_return']);
  expect(eligibleRowActions({
    ...request, feedback: 'still_off', previousCue: 'Keep your torso still.', previousActionId: 'steady_torso',
    priorOutcomes: [
      { spokenCue: 'Avoid rocking backward.', actionId: 'foot_support', outcome: 'still_off' },
      { spokenCue: 'Plant your feet.', actionId: 'foot_support', outcome: 'still_off' },
      { spokenCue: 'Sit tall.', actionId: 'steady_torso', outcome: 'still_off' },
    ],
  })).toEqual(['elbow_path', 'controlled_return']);
});

test('an unsupported exercise or felt region cannot receive row technique', () => {
  expect(eligibleRowActions({ ...request, exerciseId: 'seated-pec-fly' })).toEqual([]);
  expect(eligibleRowActions({ ...request, feltRegions: [{ muscle: 'shoulders', side: 'left', view: 'back' }] })).toEqual([]);
});
