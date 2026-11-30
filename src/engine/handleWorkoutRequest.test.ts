import { expect, test, vi } from 'vitest';

import { chestDayPlan } from '../domain/chestDayPlan';
import { handleWorkoutRequest } from './handleWorkoutRequest';
import { createWorkoutState, transitionWorkout } from './workoutMachine';

const decision = (intent: 'answer' | 'complete_set', spokenCue: string, answerKind: 'coaching' | 'remaining_sets' = 'coaching') => ({
  intent, answerKind, response: { spokenCue, mentalCue: null, disposition: 'coach' as const, directive: null },
});

test('one request shares context, persists the action, then speaks one cue', async () => {
  const briefing = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(briefing, { type: 'START_SET', atMs: 2_000 });
  const order: string[] = [];
  const decide = vi.fn(async (request: unknown) => {
    order.push('decide');
    expect(request).toMatchObject({ transcript: 'done with this set', context: { phase: 'active_set', setElapsedSec: 60 } });
    return { decision: decision('complete_set', 'Set logged. Take a breath.'), modelId: 'test-model', requestMs: 45 };
  });
  const persist = vi.fn(async (event: Parameters<typeof transitionWorkout>[1]) => {
    order.push('persist');
    return transitionWorkout(active, event);
  });
  const speaker = {
    speak: vi.fn(async (cue: string) => {
      order.push('speak');
      expect(cue).toBe('Set logged. Take a breath.');
      return { firstAudioMs: 20, completedMs: 800, cacheHit: false };
    }),
    stop: vi.fn(async () => {}),
  };
  const handled = await handleWorkoutRequest(active, ' done with this set ', 9, { decide, persist, speaker }, () => 62_000);
  expect(order).toEqual(['decide', 'persist', 'speak']);
  expect(persist).toHaveBeenCalledWith({ type: 'COMPLETE_SET', atMs: 62_000, reps: 9 });
  expect(handled.state.setResults).toHaveLength(1);
  expect(handled.speech?.completedMs).toBe(800);
});

test('an unheard request never contacts the model or speaks', async () => {
  const decide = vi.fn();
  const persist = vi.fn();
  await expect(handleWorkoutRequest(createWorkoutState(chestDayPlan), '   ', 10, { decide, persist }, () => 1_000))
    .rejects.toThrow('No workout request was heard.');
  expect(decide).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
});

test('local status answer corrects model prose before speaking', async () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  const afterSet = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 62_000, reps: 10 });
  const spoken: string[] = [];
  const handled = await handleWorkoutRequest(afterSet, 'how many more sets do I have?', 10, {
    decide: async () => ({ decision: decision('answer', 'One set remains.', 'remaining_sets'), modelId: 'test-model', requestMs: 50 }),
    persist: async () => { throw new Error('A status answer must not persist an action.'); },
    speaker: { speak: async (cue) => { spoken.push(cue); return { firstAudioMs: 10, completedMs: 500, cacheHit: false }; }, stop: async () => {} },
  }, () => 63_000);
  expect(spoken).toEqual(['You have 2 sets left.']);
  expect(handled.cue).toBe('You have 2 sets left.');
});

test('a pain interruption discards a pending model action before persistence or speech', async () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  const persist = vi.fn();
  const speak = vi.fn();
  await expect(handleWorkoutRequest(active, 'done', 10, {
    decide: async () => ({ decision: decision('complete_set', 'Set logged.'), modelId: 'test-model', requestMs: 50 }),
    persist,
    speaker: { speak, stop: vi.fn() },
    shouldContinue: () => false,
  }, () => 3_000)).rejects.toThrow('Workout request interrupted.');
  expect(persist).not.toHaveBeenCalled();
  expect(speak).not.toHaveBeenCalled();
});

test('a playback failure keeps the completed set saved and its cue visible', async () => {
  const started = transitionWorkout(createWorkoutState(chestDayPlan), { type: 'START_BRIEFING', atMs: 1_000 });
  const active = transitionWorkout(started, { type: 'START_SET', atMs: 2_000 });
  let saved = active;
  const visibleCues: string[] = [];
  await expect(handleWorkoutRequest(active, 'I finished this set', 9, {
    decide: async () => ({ decision: decision('complete_set', 'Set logged. Take a breath.'), modelId: 'test-model', requestMs: 50 }),
    persist: async (event) => { saved = transitionWorkout(active, event); return saved; },
    onCueReady: (cue) => visibleCues.push(cue),
    speaker: { speak: async () => { throw new Error('Speaker unavailable'); }, stop: async () => {} },
  }, () => 62_000)).rejects.toThrow('Speaker unavailable');
  expect(saved.setResults).toHaveLength(1);
  expect(visibleCues).toEqual(['Set logged. Take a breath.']);
});
