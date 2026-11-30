import { sameFeltRegion, type FeltRegion } from './bodyRegionConcern';
import type { CoachMemoryContext, FormCheckAttemptSummary } from './formCheckHistory';
import { RowCoachingActionIdSchema, type RowCoachingActionId } from './formCoachContract';
import type { WorkoutState } from '../engine/workoutMachine';

export interface PriorCueOutcome {
  readonly spokenCue: string;
  readonly mentalCue?: string | null;
  readonly context?: CoachMemoryContext | null;
  readonly actionId?: RowCoachingActionId | null;
  readonly outcome: 'still_off' | 'felt_right';
  readonly concernId?: string;
  readonly sessionId?: string;
  readonly setNumber?: number;
  readonly sourceId?: string;
  readonly contentVersion?: string;
  readonly modelId?: string | null;
  readonly presentedAtMs?: number;
}

export interface CoachMemoryEntry {
  readonly exerciseId: string;
  readonly target: FormCheckAttemptSummary['target'];
  readonly feltRegions: readonly FeltRegion[];
  readonly spokenCue: string;
  readonly mentalCue: string | null;
  readonly context: CoachMemoryContext | null;
  readonly actionId: string | null;
  readonly outcome: 'still_off' | 'felt_right';
  readonly concernId: string;
  readonly sessionId: string;
  readonly setNumber: number;
  readonly sourceId: string;
  readonly contentVersion: string;
  readonly modelId: string | null;
  readonly presentedAtMs: number;
}

// Only explicit outcomes from performed sets become coach memory. Exploratory
// edits and synthetic evaluation rows remain available in history for debugging
// but cannot steer a later workout.
export function relevantCoachMemory(
  attempts: readonly FormCheckAttemptSummary[],
  exerciseId: string,
  feltRegions: readonly FeltRegion[],
  concernId: string,
  context: CoachMemoryContext | null = null,
): CoachMemoryEntry[] {
  return attempts.filter((attempt) =>
    attempt.concernId !== concernId &&
    attempt.exerciseId === exerciseId &&
    attempt.origin === 'performed_set' &&
    attempt.sessionId !== null &&
    attempt.setNumber !== null &&
    attempt.feltRegions.length === feltRegions.length &&
    feltRegions.every((region) => attempt.feltRegions.some((felt) => sameFeltRegion(region, felt))) &&
    (context === null || (attempt.context !== null &&
      attempt.context.equipment === context.equipment && attempt.context.setupId === context.setupId)) &&
    (attempt.outcome === 'still_off' || attempt.outcome === 'felt_right'),
  ).slice(-20).map(({ exerciseId: rememberedExerciseId, target, feltRegions: rememberedRegions,
    spokenCue, mentalCue, context: rememberedContext, actionId, outcome, concernId: rememberedConcernId, sessionId,
    setNumber, sourceId, contentVersion, modelId, presentedAtMs }) => ({
    exerciseId: rememberedExerciseId,
    target,
    feltRegions: rememberedRegions,
    spokenCue,
    mentalCue,
    context: rememberedContext,
    actionId: actionId ?? null,
    outcome: outcome as PriorCueOutcome['outcome'],
    concernId: rememberedConcernId,
    sessionId: sessionId!,
    setNumber: setNumber!,
    sourceId,
    contentVersion,
    modelId,
    presentedAtMs,
  }));
}

export function relevantCueOutcomes(
  attempts: readonly FormCheckAttemptSummary[],
  exerciseId: string,
  feltRegions: readonly FeltRegion[],
  concernId: string,
  context: CoachMemoryContext | null = null,
): PriorCueOutcome[] {
  return relevantCoachMemory(attempts, exerciseId, feltRegions, concernId, context).map((entry) => {
    const actionId = RowCoachingActionIdSchema.safeParse(entry.actionId);
    return {
      spokenCue: entry.spokenCue,
      mentalCue: entry.mentalCue,
      context: entry.context,
      outcome: entry.outcome,
      concernId: entry.concernId,
      sessionId: entry.sessionId,
      setNumber: entry.setNumber,
      sourceId: entry.sourceId,
      contentVersion: entry.contentVersion,
      modelId: entry.modelId,
      presentedAtMs: entry.presentedAtMs,
      actionId: actionId.success ? actionId.data : null,
    };
  });
}

export function formCheckSetContext(
  state: WorkoutState,
  sessionId: string,
  exerciseId: string,
): { sessionId: string | null; setNumber: number | null } {
  if (state.plan.exerciseId !== exerciseId || state.painReported) return { sessionId: null, setNumber: null };
  if (state.phase === 'active_set') return { sessionId, setNumber: state.nextSetIndex + 1 };
  if (state.phase === 'post_set_checkin' || state.phase === 'troubleshooting') {
    const setNumber = state.setResults.at(-1)?.setNumber ?? null;
    return setNumber === null ? { sessionId: null, setNumber: null } : { sessionId, setNumber };
  }
  return { sessionId: null, setNumber: null };
}
