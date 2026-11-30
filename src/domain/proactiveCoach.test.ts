import { expect, test } from 'vitest';

import { createWorkoutState, transitionWorkout } from '../engine/workoutMachine';
import { seatedRowPlan } from './workoutPlans';
import type { FormCheckAttemptSummary } from './formCheckHistory';
import { proactiveOpportunity, validateProactiveDecision } from './proactiveCoach';

const briefing = transitionWorkout(createWorkoutState(seatedRowPlan), { type: 'START_BRIEFING', atMs: 100 });
const active = transitionWorkout(briefing, { type: 'START_SET', atMs: 200 });
const checkin = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 1200, reps: 12 });
const resting = transitionWorkout(checkin, { type: 'START_REST', atMs: 1300 });
const attempt: FormCheckAttemptSummary = {
  concernId: 'real-row-1', exerciseId: 'seated-cable-row', sessionId: 'workout-row-1', setNumber: 1,
  attemptNumber: 1, origin: 'performed_set', target: 'lats',
  feltRegions: [{ muscle: 'lower_back', side: 'center', view: 'back' }],
  sourceId: 'ace-seated-row-draft-v1', contentVersion: 'ace-seated-row-draft-v1', modelId: 'candidate',
  actionId: 'steady_torso', spokenCue: 'Keep your torso steady.', mentalCue: 'Picture a quiet torso.',
  context: { equipment: 'Cable row station', setupId: null }, outcome: 'still_off', presentedAtMs: 500,
};

test('a relevant real outcome opens one next-set opportunity; exploratory history does not', () => {
  expect(proactiveOpportunity(briefing, 'workout-row-1', [attempt])).toBeNull();
  expect(proactiveOpportunity(resting, 'workout-row-1', [{ ...attempt, sessionId: null, setNumber: null }])).toBeNull();
  expect(proactiveOpportunity(resting, 'workout-row-1', [{ ...attempt, origin: 'synthetic' }])).toBeNull();
  expect(proactiveOpportunity(resting, 'workout-row-1', [attempt])).toMatchObject({
    upcomingSetNumber: 2, eligibleActions: ['foot_support', 'elbow_path', 'controlled_return'],
  });
  expect(proactiveOpportunity(resting, 'workout-row-1', [attempt, {
    ...attempt, attemptNumber: 2, actionId: 'foot_support',
    spokenCue: 'Keep your feet planted.', outcome: 'awaiting_feedback', presentedAtMs: 800,
  }])).toBeNull();
  expect(proactiveOpportunity(resting, 'workout-row-1', [attempt, {
    ...attempt, attemptNumber: 2, outcome: 'dismissed', presentedAtMs: 800,
  }])).toBeNull();
});

test('proactive decision can stay silent but cannot repeat a failed or ungrounded action', () => {
  const request = proactiveOpportunity(resting, 'workout-row-1', [attempt])!;
  expect(validateProactiveDecision(request, {
    speak: false, sourceId: null, actionId: null, spokenCue: null, reason: 'uncertain',
  }).speak).toBe(false);
  expect(() => validateProactiveDecision(request, {
    speak: true, sourceId: 'ace-seated-row-draft-v1', actionId: 'steady_torso',
    spokenCue: 'Keep your torso steady.', reason: 'useful_next_set',
  })).toThrow('eligible');
  expect(validateProactiveDecision(request, {
    speak: true, sourceId: 'ace-seated-row-draft-v1', actionId: 'elbow_path',
    spokenCue: 'Try drawing your elbows beside your ribs on this set.', reason: 'useful_next_set',
  }).actionId).toBe('elbow_path');
});
