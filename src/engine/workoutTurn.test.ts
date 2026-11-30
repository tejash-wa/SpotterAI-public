import { expect, test } from 'vitest';

import { chestDayPlan } from '../domain/chestDayPlan';
import { applyWorkoutTurn, buildWorkoutTurnContext } from './workoutTurn';
import { createWorkoutState, transitionWorkout } from './workoutMachine';

const coaching = (intent: string, spokenCue: string, disposition = 'coach', answerKind = 'coaching') => ({
  intent,
  answerKind,
  response: { spokenCue, mentalCue: null, disposition, directive: null },
});

test('a natural set-count request receives the real session context without a phrase rule', () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  const afterSet = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 62_000, reps: 10 });
  expect(buildWorkoutTurnContext(afterSet, 63_000, 10)).toMatchObject({
    exerciseId: 'seated-pec-fly', phase: 'post_set_checkin', setNumber: 2,
    totalSets: 3, completedSets: 1, restRemainingSec: null, painReported: false,
  });
  expect(applyWorkoutTurn(afterSet, coaching('answer', 'There is one set left.', 'coach', 'remaining_sets'), 63_000, 10)).toEqual({
    event: null, spokenCue: 'You have 2 sets left.', accepted: true,
  });
});

test('rest time is spoken from the current wall-clock deadline', () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  const afterSet = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 62_000, reps: 10 });
  const resting = transitionWorkout(afterSet, { type: 'START_REST', atMs: 63_000 });
  expect(applyWorkoutTurn(resting, coaching('answer', 'Rest for a while.', 'coach', 'rest_remaining'), 73_000, 10).spokenCue)
    .toBe('You have 1 minute and 20 seconds of rest left.');
});

test('a structured completion uses the same persisted workout event as the screen', () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  expect(applyWorkoutTurn(active, coaching('complete_set', 'Set logged. Take a breath.'), 62_000, 9).event).toEqual({
    type: 'COMPLETE_SET', atMs: 62_000, reps: 9,
  });
});

test('pain disposition always stops the set and uses trainer guidance', () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  expect(applyWorkoutTurn(active, coaching('answer', 'Try another rep.', 'stop_and_consult_trainer'), 3_000, 10)).toEqual({
    event: { type: 'PAIN_REPORTED', atMs: 3_000 },
    spokenCue: 'Stop this set and speak with the on-site trainer.', accepted: true,
  });
});

test('invalid state transitions are not applied', () => {
  const idle = createWorkoutState(chestDayPlan);
  expect(applyWorkoutTurn(idle, coaching('complete_set', 'Set complete.'), 1_000, 10)).toEqual({
    event: null, spokenCue: 'That action is not available in this part of your workout.', accepted: false,
  });
});
