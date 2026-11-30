import { expect, test } from 'vitest';

import { boundUnreviewedFormAdvice, type WorkoutTurnDecision, type WorkoutTurnRequest } from './workoutTurnContract';

const request: WorkoutTurnRequest = {
  transcript: 'I feel my lower back during seated cable row. How should I pull?',
  context: {
    exerciseId: 'seated-cable-row', phase: 'post_set_checkin', setNumber: 1,
    totalSets: 3, completedSets: 1, selectedReps: 0, setElapsedSec: null,
    restRemainingSec: null, predictedSetDurationSec: null, painReported: false,
  },
};
const decision: WorkoutTurnDecision = {
  intent: 'answer', answerKind: 'coaching',
  response: { spokenCue: 'Invented mechanical advice.', mentalCue: null, disposition: 'coach', directive: null },
};

test('unreviewed row technique is routed to the prepared visual form check', () => {
  expect(boundUnreviewedFormAdvice(request, decision).response.spokenCue).toContain('Open the body map');
  expect(boundUnreviewedFormAdvice({ ...request, transcript: 'What can I use instead of the row machine?' }, decision)).toBe(decision);
  expect(boundUnreviewedFormAdvice(request, {
    ...decision, response: { ...decision.response, disposition: 'stop_and_consult_trainer' },
  }).response.disposition).toBe('stop_and_consult_trainer');
});
