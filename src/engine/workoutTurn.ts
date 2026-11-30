import {
  WorkoutTurnDecisionSchema,
  type WorkoutTurnContext,
} from '../domain/workoutTurnContract';
import {
  deterministicCues,
  getCadencePrediction,
  getCurrentSet,
  getRestRemainingSec,
  getSetElapsedSec,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutMachine';
export function buildWorkoutTurnContext(state: WorkoutState, nowMs: number, selectedReps: number): WorkoutTurnContext {
  const current = getCurrentSet(state);
  return {
    exerciseId: state.plan.exerciseId,
    phase: state.phase,
    setNumber: Math.min(state.nextSetIndex + 1, state.plan.sets.length),
    totalSets: state.plan.sets.length,
    completedSets: state.setResults.filter((result) => result.outcome === 'completed').length,
    selectedReps: current ? selectedReps : 0,
    setElapsedSec: getSetElapsedSec(state, nowMs),
    restRemainingSec: getRestRemainingSec(state, nowMs),
    predictedSetDurationSec: getCadencePrediction(state)?.predictedDurationSec ?? null,
    painReported: state.painReported,
  };
}

export interface AppliedWorkoutTurn {
  readonly event: WorkoutEvent | null;
  readonly spokenCue: string;
  readonly accepted: boolean;
}

function speakDuration(seconds: number): string {
  const rounded = Math.ceil(seconds);
  const minutes = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  if (minutes === 0) return `${remainder} second${remainder === 1 ? '' : 's'}`;
  if (remainder === 0) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return `${minutes} minute${minutes === 1 ? '' : 's'} and ${remainder} second${remainder === 1 ? '' : 's'}`;
}

function statusCue(state: WorkoutState, answerKind: string, nowMs: number): string | null {
  if (answerKind === 'remaining_sets') {
    const remaining = state.plan.sets.length - state.setResults.length;
    return remaining === 0 ? 'You have no sets left.' : `You have ${remaining} set${remaining === 1 ? '' : 's'} left.`;
  }
  if (answerKind === 'rest_remaining') {
    const seconds = getRestRemainingSec(state, nowMs);
    return seconds === null ? 'You are not resting right now.' : `You have ${speakDuration(seconds)} of rest left.`;
  }
  if (answerKind === 'set_elapsed') {
    const seconds = getSetElapsedSec(state, nowMs);
    return seconds === null ? 'There is no active set right now.' : `This set has lasted ${speakDuration(seconds)}.`;
  }
  return null;
}

export function applyWorkoutTurn(
  state: WorkoutState, decisionInput: unknown, nowMs: number, selectedReps: number,
): AppliedWorkoutTurn {
  const decision = WorkoutTurnDecisionSchema.parse(decisionInput);
  if (state.painReported) {
    return { event: null, spokenCue: deterministicCues.pain_stop, accepted: true };
  }
  if (decision.response.disposition === 'stop_and_consult_trainer' || decision.intent === 'stop_for_pain') {
    const event: WorkoutEvent = { type: 'PAIN_REPORTED', atMs: nowMs };
    return {
      event: transitionWorkout(state, event) === state ? null : event,
      spokenCue: deterministicCues.pain_stop,
      accepted: true,
    };
  }

  let event: WorkoutEvent | null = null;
  switch (decision.intent) {
    case 'answer': break;
    case 'start_set': event = { type: 'START_SET', atMs: nowMs }; break;
    case 'complete_set': event = { type: 'COMPLETE_SET', atMs: nowMs, reps: selectedReps }; break;
    case 'start_rest': event = { type: 'START_REST', atMs: nowMs }; break;
    case 'resume': event = state.phase === 'resting'
      ? { type: state.restEndsAtMs !== null && nowMs >= state.restEndsAtMs ? 'REST_COMPLETE' : 'SKIP_REST', atMs: nowMs }
      : null; break;
  }
  if (event && transitionWorkout(state, event) === state) {
    return { event: null, spokenCue: 'That action is not available in this part of your workout.', accepted: false };
  }
  if (decision.intent === 'resume' && !event) {
    return { event: null, spokenCue: 'You are not resting right now.', accepted: false };
  }
  return {
    event,
    spokenCue: decision.intent === 'answer'
      ? statusCue(state, decision.answerKind, nowMs) ?? decision.response.spokenCue
      : decision.response.spokenCue,
    accepted: true,
  };
}
