import type { CadencePrediction, SetType, WorkoutPhase } from '../domain/contracts';

import { predictCadence, updateFatigueAlpha } from './cadenceEstimator';

export interface PlannedSet {
  readonly id: string;
  readonly setType: SetType;
  readonly targetReps: number;
  readonly weightKg: number | null;
  readonly tempoHoldSec?: number;
}

export interface WorkoutPlan {
  readonly exerciseId: string;
  readonly sets: readonly PlannedSet[];
  readonly restDurationSec: number;
}

export interface SetResult {
  readonly planSetId: string;
  readonly setNumber: number;
  readonly startedAtMs: number;
  readonly endedAtMs: number;
  readonly durationSec: number;
  readonly reps: number | null;
  readonly outcome: 'completed' | 'stopped_for_pain';
}

// A later input channel may supply these words. The domain does not infer a cause.
export interface FormConcernReport {
  readonly intendedArea?: string;
  readonly perceivedArea?: string;
}

export const deterministicCues = {
  ready: 'Set up your seated pec fly. Start when you are ready.',
  set_started: 'Move with control. You can end the set at any time.',
  set_checkin: 'How is the set going? End it when you are done.',
  set_complete: 'Set logged. Take a breath before the next set.',
  rest_started: 'Rest now. Your next set is ready when the timer ends.',
  rest_complete: 'Rest complete. Set up for the next set.',
  form_concern: 'Pause and check your setup. Tell me what feels different.',
  pain_stop: 'Stop this set and speak with the on-site trainer.',
  workout_complete: 'Workout finished.',
} as const;

export type DeterministicCueId = keyof typeof deterministicCues;

export interface WorkoutState {
  readonly plan: WorkoutPlan;
  readonly phase: WorkoutPhase;
  readonly sessionStartedAtMs: number | null;
  readonly sessionCompletedAtMs: number | null;
  readonly nextSetIndex: number;
  readonly activeSetStartedAtMs: number | null;
  readonly restEndsAtMs: number | null;
  readonly lastSetDurationSec: number | null;
  readonly setResults: readonly SetResult[];
  readonly fatigueAlpha: number;
  readonly painReported: boolean;
  readonly formConcern: FormConcernReport | null;
  readonly cueId: DeterministicCueId | null;
}

export type WorkoutEvent =
  | { readonly type: 'START_BRIEFING'; readonly atMs: number }
  | { readonly type: 'START_SET'; readonly atMs: number }
  | { readonly type: 'COMPLETE_SET'; readonly atMs: number; readonly reps: number }
  | { readonly type: 'START_REST'; readonly atMs: number }
  | { readonly type: 'REST_COMPLETE'; readonly atMs: number }
  | { readonly type: 'SKIP_REST'; readonly atMs: number }
  | { readonly type: 'FORM_CONCERN'; readonly report: FormConcernReport }
  | { readonly type: 'RESUME_CHECKIN' }
  | { readonly type: 'PAIN_REPORTED'; readonly atMs: number }
  | { readonly type: 'FINISH_WORKOUT'; readonly atMs: number }
  | { readonly type: 'RESET' };

function requireTime(atMs: number): void {
  if (!Number.isFinite(atMs) || atMs < 0) throw new Error('atMs must be a nonnegative wall-clock time');
}

export function createWorkoutState(plan: WorkoutPlan): WorkoutState {
  if (!plan.exerciseId || !plan.sets.length || !Number.isFinite(plan.restDurationSec) || plan.restDurationSec < 0) {
    throw new Error('workout plan requires an exercise, sets, and a nonnegative rest duration');
  }
  if (new Set(plan.sets.map((set) => set.id)).size !== plan.sets.length ||
      plan.sets.some((set) => !set.id || !Number.isInteger(set.targetReps) || set.targetReps < 1 ||
        (set.weightKg !== null && (!Number.isFinite(set.weightKg) || set.weightKg < 0)) ||
        (set.tempoHoldSec !== undefined && (!Number.isFinite(set.tempoHoldSec) || set.tempoHoldSec < 0)))) {
    throw new Error('planned sets require unique IDs and valid repetitions, weights, and holds');
  }
  return {
    plan,
    phase: 'idle',
    sessionStartedAtMs: null,
    sessionCompletedAtMs: null,
    nextSetIndex: 0,
    activeSetStartedAtMs: null,
    restEndsAtMs: null,
    lastSetDurationSec: null,
    setResults: [],
    fatigueAlpha: 0.12,
    painReported: false,
    formConcern: null,
    cueId: null,
  };
}

export function getCurrentSet(state: WorkoutState): PlannedSet | null {
  return state.plan.sets[state.nextSetIndex] ?? null;
}

export function getCadencePrediction(state: WorkoutState): CadencePrediction | null {
  const first = state.setResults.find((result) => result.outcome === 'completed');
  const planned = getCurrentSet(state);
  if (!first || !planned || !first.reps || first.durationSec <= 0 || state.painReported) return null;
  return predictCadence({
    baseDurationSec: first.durationSec,
    baseReps: first.reps,
    setIndex: state.nextSetIndex + 1,
    targetReps: planned.targetReps,
    fatigueAlpha: state.fatigueAlpha,
    ...(planned.tempoHoldSec === undefined ? {} : { tempoHoldSec: planned.tempoHoldSec }),
  });
}

export function getSetElapsedSec(state: WorkoutState, atMs: number): number | null {
  requireTime(atMs);
  return state.activeSetStartedAtMs === null
    ? null
    : Math.max(0, (atMs - state.activeSetStartedAtMs) / 1000);
}

export function getRestRemainingSec(state: WorkoutState, atMs: number): number | null {
  requireTime(atMs);
  return state.restEndsAtMs === null
    ? null
    : Math.max(0, (state.restEndsAtMs - atMs) / 1000);
}

export function getDueCue(state: WorkoutState, atMs: number): DeterministicCueId | null {
  if (state.phase !== 'active_set') return null;
  const elapsed = getSetElapsedSec(state, atMs);
  const prediction = getCadencePrediction(state);
  return elapsed !== null && prediction && elapsed >= prediction.promptAtElapsedSec
    ? 'set_checkin'
    : null;
}

export function transitionWorkout(state: WorkoutState, event: WorkoutEvent): WorkoutState {
  if ('atMs' in event) requireTime(event.atMs);
  switch (event.type) {
    case 'START_BRIEFING':
      return state.phase === 'idle'
        ? { ...state, phase: 'briefing', sessionStartedAtMs: event.atMs, cueId: 'ready' }
        : state;
    case 'START_SET':
      if (state.phase !== 'briefing' || !getCurrentSet(state) || state.painReported ||
          (state.sessionStartedAtMs !== null && event.atMs < state.sessionStartedAtMs)) return state;
      return { ...state, phase: 'active_set', activeSetStartedAtMs: event.atMs, cueId: 'set_started' };
    case 'COMPLETE_SET': {
      if (state.phase !== 'active_set' || state.activeSetStartedAtMs === null ||
          event.atMs < state.activeSetStartedAtMs || !Number.isInteger(event.reps) || event.reps < 0) return state;
      const current = getCurrentSet(state);
      if (!current) return state;
      const durationSec = (event.atMs - state.activeSetStartedAtMs) / 1000;
      const result: SetResult = {
        planSetId: current.id,
        setNumber: state.nextSetIndex + 1,
        startedAtMs: state.activeSetStartedAtMs,
        endedAtMs: event.atMs,
        durationSec,
        reps: event.reps,
        outcome: 'completed',
      };
      const first = state.setResults.find((item) => item.outcome === 'completed');
      const fatigueAlpha = first && first.reps && first.durationSec > 0 && event.reps && durationSec > 0
        ? updateFatigueAlpha({
            baseDurationSec: first.durationSec,
            setIndex: result.setNumber,
            actualDurationSec: durationSec * first.reps / event.reps,
            previousAlpha: state.fatigueAlpha,
          })
        : state.fatigueAlpha;
      return {
        ...state,
        phase: 'post_set_checkin',
        nextSetIndex: state.nextSetIndex + 1,
        activeSetStartedAtMs: null,
        lastSetDurationSec: durationSec,
        setResults: [...state.setResults, result],
        fatigueAlpha,
        cueId: 'set_complete',
      };
    }
    case 'START_REST':
      return state.phase === 'post_set_checkin' && getCurrentSet(state) && !state.painReported &&
        event.atMs >= (state.setResults.at(-1)?.endedAtMs ?? 0)
        ? { ...state, phase: 'resting', restEndsAtMs: event.atMs + state.plan.restDurationSec * 1000, cueId: 'rest_started' }
        : state;
    case 'REST_COMPLETE':
      return state.phase === 'resting' && state.restEndsAtMs !== null && event.atMs >= state.restEndsAtMs
        ? { ...state, phase: 'briefing', restEndsAtMs: null, cueId: 'rest_complete' }
        : state;
    case 'SKIP_REST':
      return state.phase === 'resting'
        ? { ...state, phase: 'briefing', restEndsAtMs: null, cueId: 'rest_complete' }
        : state;
    case 'FORM_CONCERN':
      return state.phase === 'post_set_checkin' && !state.painReported
        ? { ...state, phase: 'troubleshooting', formConcern: event.report, cueId: 'form_concern' }
        : state;
    case 'RESUME_CHECKIN':
      return state.phase === 'troubleshooting'
        ? { ...state, phase: 'post_set_checkin', cueId: 'set_complete' }
        : state;
    case 'PAIN_REPORTED': {
      if (state.phase === 'active_set' && state.activeSetStartedAtMs !== null && event.atMs >= state.activeSetStartedAtMs) {
        const current = getCurrentSet(state);
        if (!current) return state;
        return {
          ...state,
          phase: 'post_set_checkin',
          activeSetStartedAtMs: null,
          painReported: true,
          setResults: [...state.setResults, {
            planSetId: current.id,
            setNumber: state.nextSetIndex + 1,
            startedAtMs: state.activeSetStartedAtMs,
            endedAtMs: event.atMs,
            durationSec: (event.atMs - state.activeSetStartedAtMs) / 1000,
            reps: null,
            outcome: 'stopped_for_pain',
          }],
          cueId: 'pain_stop',
        };
      }
      return ['post_set_checkin', 'troubleshooting', 'briefing', 'resting'].includes(state.phase)
        ? { ...state, phase: 'post_set_checkin', restEndsAtMs: null, painReported: true, cueId: 'pain_stop' }
        : state;
    }
    case 'FINISH_WORKOUT':
      return ['briefing', 'post_set_checkin', 'troubleshooting'].includes(state.phase) &&
        state.sessionStartedAtMs !== null && event.atMs >= state.sessionStartedAtMs
        ? { ...state, phase: 'completed', sessionCompletedAtMs: event.atMs, cueId: 'workout_complete' }
        : state;
    case 'RESET':
      return createWorkoutState(state.plan);
  }
}
