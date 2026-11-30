import type { WorkoutTurnRequest } from '../domain/workoutTurnContract';
import type { TextToSpeechPort, TextToSpeechResult } from '../ports/voice';
import type { WorkoutTurnResult } from '../ports/workoutTurn';
import { applyWorkoutTurn, buildWorkoutTurnContext } from './workoutTurn';
import type { WorkoutEvent, WorkoutState } from './workoutMachine';

export interface WorkoutRequestHandlers {
  readonly decide: (request: WorkoutTurnRequest) => Promise<WorkoutTurnResult>;
  readonly persist: (event: WorkoutEvent) => Promise<WorkoutState>;
  readonly speaker?: TextToSpeechPort;
  readonly shouldContinue?: () => boolean;
  readonly onCueReady?: (cue: string) => void;
}

export interface HandledWorkoutRequest {
  readonly state: WorkoutState;
  readonly cue: string;
  readonly accepted: boolean;
  readonly modelId: string;
  readonly requestMs: number;
  readonly speech: TextToSpeechResult | null;
}

// Text and speech input meet here. Persistence finishes before a cue may claim an action happened.
export async function handleWorkoutRequest(
  state: WorkoutState,
  transcript: string,
  selectedReps: number,
  handlers: WorkoutRequestHandlers,
  now: () => number = Date.now,
): Promise<HandledWorkoutRequest> {
  const request: WorkoutTurnRequest = {
    transcript: transcript.trim(),
    context: buildWorkoutTurnContext(state, now(), selectedReps),
  };
  if (!request.transcript) throw new Error('No workout request was heard.');
  const result = await handlers.decide(request);
  if (handlers.shouldContinue?.() === false) throw new Error('Workout request interrupted.');
  const applied = applyWorkoutTurn(state, result.decision, now(), selectedReps);
  const next = applied.event ? await handlers.persist(applied.event) : state;
  if (handlers.shouldContinue?.() === false) throw new Error('Workout request interrupted.');
  handlers.onCueReady?.(applied.spokenCue);
  const speech = handlers.speaker ? await handlers.speaker.speak(applied.spokenCue) : null;
  return {
    state: next,
    cue: applied.spokenCue,
    accepted: applied.accepted,
    modelId: result.modelId,
    requestMs: result.requestMs,
    speech,
  };
}
