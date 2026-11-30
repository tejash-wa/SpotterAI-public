import { describe, expect, it } from 'vitest';

import { chestDayPlan } from '../domain/chestDayPlan';

import {
  createWorkoutState,
  deterministicCues,
  getCadencePrediction,
  getDueCue,
  getRestRemainingSec,
  getSetElapsedSec,
  transitionWorkout,
} from './workoutMachine';

const start = () => {
  const idle = createWorkoutState(chestDayPlan);
  const briefing = transitionWorkout(idle, { type: 'START_BRIEFING', atMs: 1_000 });
  return transitionWorkout(briefing, { type: 'START_SET', atMs: 2_000 });
};

describe('workout loop', () => {
  it('uses wall-clock timestamps for a set and for rest after backgrounding', () => {
    const active = start();
    expect(getSetElapsedSec(active, 38_000)).toBe(36);
    const completed = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 38_000, reps: 12 });
    expect(completed.lastSetDurationSec).toBe(36);
    expect(completed.setResults[0]).toMatchObject({
      planSetId: 'pec-fly-warmup',
      durationSec: 36,
      outcome: 'completed',
    });
    const resting = transitionWorkout(completed, { type: 'START_REST', atMs: 40_000 });
    expect(getRestRemainingSec(resting, 100_000)).toBe(30);
    expect(transitionWorkout(resting, { type: 'REST_COMPLETE', atMs: 100_000 })).toBe(resting);
    expect(transitionWorkout(resting, { type: 'REST_COMPLETE', atMs: 130_000 }).phase).toBe('briefing');
  });

  it('changes later predictions from measured early completion', () => {
    const first = transitionWorkout(start(), { type: 'COMPLETE_SET', atMs: 38_000, reps: 12 });
    expect(getCadencePrediction(first)?.predictedDurationSec).toBe(33.6);
    const resting = transitionWorkout(first, { type: 'START_REST', atMs: 40_000 });
    const briefing = transitionWorkout(resting, { type: 'REST_COMPLETE', atMs: 130_000 });
    const active = transitionWorkout(briefing, { type: 'START_SET', atMs: 131_000 });
    expect(getDueCue(active, 169_000)).toBe('set_checkin');
    const second = transitionWorkout(active, { type: 'COMPLETE_SET', atMs: 151_000, reps: 10 });
    expect(second.fatigueAlpha).toBe(0.08);
    expect(getCadencePrediction(second)?.predictedDurationSec).toBe(34.8);
    expect(second.setResults).toHaveLength(2);
    expect(transitionWorkout(second, { type: 'COMPLETE_SET', atMs: 152_000, reps: 10 })).toBe(second);
  });

  it('stops an active set for pain and never offers another set', () => {
    const stopped = transitionWorkout(start(), { type: 'PAIN_REPORTED', atMs: 12_000 });
    expect(stopped.phase).toBe('post_set_checkin');
    expect(stopped.activeSetStartedAtMs).toBeNull();
    expect(stopped.setResults[0]).toMatchObject({
      outcome: 'stopped_for_pain',
      durationSec: 10,
      reps: null,
    });
    expect(stopped.cueId).toBe('pain_stop');
    expect(deterministicCues[stopped.cueId!]).toContain('on-site trainer');
    expect(transitionWorkout(stopped, { type: 'START_REST', atMs: 13_000 })).toBe(stopped);
    expect(getCadencePrediction(stopped)).toBeNull();
  });

  it('can resume a set early without changing the wall-clock set history', () => {
    const completed = transitionWorkout(start(), { type: 'COMPLETE_SET', atMs: 38_000, reps: 12 });
    const resting = transitionWorkout(completed, { type: 'START_REST', atMs: 39_000 });
    const resumed = transitionWorkout(resting, { type: 'SKIP_REST', atMs: 50_000 });
    expect(resumed.phase).toBe('briefing');
    expect(resumed.restEndsAtMs).toBeNull();
    expect(resumed.setResults).toEqual(completed.setResults);
  });

  it('accepts a form concern as input without interpreting its body regions', () => {
    const completed = transitionWorkout(start(), { type: 'COMPLETE_SET', atMs: 38_000, reps: 12 });
    const report = { intendedArea: 'chest', perceivedArea: 'shoulder' };
    const concern = transitionWorkout(completed, { type: 'FORM_CONCERN', report });
    expect(concern.phase).toBe('troubleshooting');
    expect(concern.formConcern).toEqual(report);
    expect(concern.cueId).toBe('form_concern');
    expect(transitionWorkout(concern, { type: 'RESUME_CHECKIN' }).phase).toBe('post_set_checkin');
  });

  it('finishes after the last set and keeps repeated events idempotent', () => {
    let state = createWorkoutState(chestDayPlan);
    state = transitionWorkout(state, { type: 'START_BRIEFING', atMs: 1_000 });
    for (let index = 0; index < 3; index += 1) {
      state = transitionWorkout(state, { type: 'START_SET', atMs: 2_000 + index * 130_000 });
      state = transitionWorkout(state, {
        type: 'COMPLETE_SET',
        atMs: 38_000 + index * 130_000,
        reps: index === 0 ? 12 : 10,
      });
      if (index < 2) {
        state = transitionWorkout(state, { type: 'START_REST', atMs: 39_000 + index * 130_000 });
        state = transitionWorkout(state, { type: 'REST_COMPLETE', atMs: 129_000 + index * 130_000 });
      }
    }
    expect(state.setResults).toHaveLength(3);
    expect(transitionWorkout(state, { type: 'START_REST', atMs: 400_000 })).toBe(state);
    const finished = transitionWorkout(state, { type: 'FINISH_WORKOUT', atMs: 400_000 });
    expect(finished.phase).toBe('completed');
    expect(finished.sessionCompletedAtMs).toBe(400_000);
  });
});
