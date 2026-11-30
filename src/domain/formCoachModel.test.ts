import { expect, test } from 'vitest';

import { formCoachModelContext, validateModelFormCoach } from './formCoachModel';

const request = {
  exerciseId: 'seated-cable-row', exerciseName: 'Seated cable row', target: 'lats' as const,
  feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
  previousCue: 'Hold your torso steady.', previousActionId: 'steady_torso' as const,
  feedback: 'still_off' as const,
  priorOutcomes: [
    { spokenCue: 'Keep your feet planted.', actionId: 'foot_support' as const, outcome: 'still_off' as const },
    { spokenCue: 'Plant both feet.', actionId: 'foot_support' as const, outcome: 'still_off' as const },
    { spokenCue: 'Sit up straight.', actionId: 'steady_torso' as const, outcome: 'still_off' as const },
  ],
};
const response = {
  sourceId: 'ace-seated-row-draft-v1', actionId: 'elbow_path',
  possibleChecks: ['Notice where your elbows travel.'],
  spokenCue: 'Draw your elbows back close to your ribs.', mentalCue: 'Picture rails beside your ribs.',
  disposition: 'coach',
};

test('model sees only grounded actions that have not failed twice', () => {
  expect(formCoachModelContext(request).eligibleActions.map(({ id }) => id))
    .toEqual(['elbow_path', 'controlled_return']);
  expect(validateModelFormCoach(request, response).actionId).toBe('elbow_path');
});

test('rejects a rephrased failed action, repeated cue, unsupported region, and overlong cue', () => {
  expect(() => validateModelFormCoach(request, { ...response, actionId: 'steady_torso' }))
    .toThrow('ineligible');
  expect(() => validateModelFormCoach(request, { ...response, spokenCue: 'Keep your feet planted.' }))
    .toThrow('repeated');
  expect(() => validateModelFormCoach(request, { ...response, spokenCue: 'word '.repeat(24) }))
    .toThrow('too long');
  expect(() => formCoachModelContext({ ...request, exerciseId: 'seated-pec-fly' }))
    .toThrow('No grounded');
});
