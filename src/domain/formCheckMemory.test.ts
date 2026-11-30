import { expect, test } from 'vitest';

import { chestDayPlan } from './chestDayPlan';
import { seatedRowPlan } from './workoutPlans';
import type { FormCheckAttemptSummary } from './formCheckHistory';
import { formCheckSetContext, relevantCoachMemory, relevantCueOutcomes } from './formCheckMemory';
import { createWorkoutState, transitionWorkout } from '../engine/workoutMachine';

const lowerBack = { muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const };
const attempt = (overrides: Partial<FormCheckAttemptSummary>): FormCheckAttemptSummary => ({
  concernId: 'old-check', exerciseId: 'seated-cable-row', sessionId: 'chest-1', setNumber: 1,
  attemptNumber: 1, origin: 'performed_set', target: 'lats', feltRegions: [lowerBack], spokenCue: 'Keep your torso steady.',
  mentalCue: 'Picture a quiet torso.', context: { equipment: 'Cable row station', setupId: 'pin-7' },
  sourceId: 'ace-seated-row-draft-v1', contentVersion: 'row-guidance-v1', modelId: 'candidate-a',
  outcome: 'still_off', presentedAtMs: 1, ...overrides,
});

test('coach memory excludes exploratory checks, other regions, current concern, and unresolved cues', () => {
  const attempts = [
    attempt({ origin: 'exploratory', sessionId: null, setNumber: null, spokenCue: 'Exploratory cue.' }),
    attempt({ origin: 'synthetic', sessionId: 'synthetic-session', setNumber: 1, spokenCue: 'Synthetic cue.' }),
    attempt({ feltRegions: [{ ...lowerBack, side: 'left' }], spokenCue: 'Other region.' }),
    attempt({ concernId: 'current', spokenCue: 'Current concern.' }),
    attempt({ outcome: 'awaiting_feedback', spokenCue: 'No answer yet.' }),
    attempt({ outcome: 'report_changed', spokenCue: 'Report changed.' }),
    attempt({ outcome: 'dismissed', spokenCue: 'Dismissed.' }),
    attempt({ outcome: 'pain', spokenCue: 'Pain stop.' }),
    attempt({ spokenCue: 'Keep your torso steady.' }),
    attempt({ outcome: 'felt_right', spokenCue: 'Plant your feet.', presentedAtMs: 2 }),
  ];
  expect(relevantCueOutcomes(attempts, 'seated-cable-row', [lowerBack], 'current')).toEqual([
    expect.objectContaining({ spokenCue: 'Keep your torso steady.', actionId: null, outcome: 'still_off', sessionId: 'chest-1' }),
    expect.objectContaining({ spokenCue: 'Plant your feet.', actionId: null, outcome: 'felt_right', sessionId: 'chest-1' }),
  ]);
});

test('coach memory keeps provenance and conflicting outcomes across workout days', () => {
  const leftTriceps = { muscle: 'triceps' as const, side: 'left' as const, view: 'back' as const };
  const attempts = [
    attempt({
      concernId: 'day-one', sessionId: 'workout-row-day-one', actionId: 'steady_torso',
      spokenCue: 'Keep your torso steady.', outcome: 'still_off', presentedAtMs: 1_000,
    }),
    attempt({
      concernId: 'day-two', sessionId: 'workout-row-day-two', actionId: 'steady_torso',
      spokenCue: 'Hold your upper body quiet.', outcome: 'felt_right', presentedAtMs: 86_401_000,
      mentalCue: 'Imagine your torso is a quiet tower.', contentVersion: 'row-guidance-v2', modelId: 'candidate-b',
    }),
    attempt({
      concernId: 'other-exercise', exerciseId: 'seated-pec-fly', target: 'chest',
      sessionId: 'workout-fly-day-two', feltRegions: [leftTriceps], actionId: 'shoulder_position',
      spokenCue: 'Set your shoulder position before moving.', outcome: 'felt_right',
    }),
    attempt({ concernId: 'interrupted', outcome: 'awaiting_feedback', spokenCue: 'Awaiting a result.' }),
  ];

  expect(relevantCoachMemory(attempts, 'seated-cable-row', [lowerBack], 'new-check',
    { equipment: 'Cable row station', setupId: 'pin-7' })).toEqual([
    expect.objectContaining({
      concernId: 'day-one', sessionId: 'workout-row-day-one', setNumber: 1,
      actionId: 'steady_torso', outcome: 'still_off', sourceId: 'ace-seated-row-draft-v1',
      contentVersion: 'row-guidance-v1', modelId: 'candidate-a', presentedAtMs: 1_000,
    }),
    expect.objectContaining({
      concernId: 'day-two', sessionId: 'workout-row-day-two', actionId: 'steady_torso',
      outcome: 'felt_right', mentalCue: 'Imagine your torso is a quiet tower.',
      context: { equipment: 'Cable row station', setupId: 'pin-7' }, contentVersion: 'row-guidance-v2', modelId: 'candidate-b',
    }),
  ]);
  expect(relevantCoachMemory(attempts, 'seated-pec-fly', [leftTriceps], 'new-fly-check')).toEqual([
    expect.objectContaining({
      concernId: 'other-exercise', exerciseId: 'seated-pec-fly', target: 'chest', actionId: 'shoulder_position',
      sessionId: 'workout-fly-day-two', outcome: 'felt_right',
    }),
  ]);
});

test('coach memory excludes a different or unknown setup when current context is known', () => {
  const attempts = [
    attempt({ concernId: 'compatible' }),
    attempt({ concernId: 'different-pin', context: { equipment: 'Cable row station', setupId: 'pin-9' } }),
    attempt({ concernId: 'different-machine', context: { equipment: 'Plate-loaded row', setupId: 'pin-7' } }),
    attempt({ concernId: 'legacy-unknown', context: null }),
  ];
  expect(relevantCoachMemory(attempts, 'seated-cable-row', [lowerBack], 'current',
    { equipment: 'Cable row station', setupId: 'pin-7' }).map(({ concernId }) => concernId)).toEqual(['compatible']);
});

test('only an actual active or just-completed set attaches to form history', () => {
  const idle = createWorkoutState(chestDayPlan);
  const briefing = transitionWorkout(idle, { type: 'START_BRIEFING', atMs: 100 });
  const active = transitionWorkout(briefing, { type: 'START_SET', atMs: 200 });
  const completedSet = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 1200, reps: 12 });
  expect(formCheckSetContext(briefing, 'chest-1', 'seated-pec-fly')).toEqual({ sessionId: null, setNumber: null });
  expect(formCheckSetContext(active, 'chest-1', 'seated-pec-fly')).toEqual({ sessionId: 'chest-1', setNumber: 1 });
  expect(formCheckSetContext(completedSet, 'chest-1', 'seated-pec-fly')).toEqual({ sessionId: 'chest-1', setNumber: 1 });
  expect(formCheckSetContext(active, 'chest-1', 'seated-cable-row')).toEqual({ sessionId: null, setNumber: null });
  const rowBriefing = transitionWorkout(createWorkoutState(seatedRowPlan), { type: 'START_BRIEFING', atMs: 100 });
  const rowActive = transitionWorkout(rowBriefing, { type: 'START_SET', atMs: 200 });
  const rowSet = transitionWorkout(rowActive, { type: 'COMPLETE_SET', atMs: 1200, reps: 12 });
  expect(formCheckSetContext(rowSet, 'workout-row-1', 'seated-cable-row'))
    .toEqual({ sessionId: 'workout-row-1', setNumber: 1 });
  expect(formCheckSetContext(rowSet, 'workout-row-1', 'seated-pec-fly'))
    .toEqual({ sessionId: null, setNumber: null });
});
