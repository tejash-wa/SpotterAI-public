import type { CadencePrediction } from '../domain/contracts';

export interface CadenceInput {
  readonly baseDurationSec: number;
  readonly setIndex: number;
  readonly targetReps: number;
  readonly baseReps: number;
  readonly fatigueAlpha?: number;
  readonly tempoHoldSec?: number;
  readonly promptGraceSec?: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function predictCadence(input: CadenceInput): CadencePrediction {
  if (input.baseDurationSec <= 0) throw new Error('baseDurationSec must be positive');
  if (!Number.isInteger(input.setIndex) || input.setIndex < 1) {
    throw new Error('setIndex must be a positive integer');
  }
  if (input.targetReps <= 0 || input.baseReps <= 0) {
    throw new Error('repetition counts must be positive');
  }

  const fatigueAlpha = clamp(input.fatigueAlpha ?? 0.12, 0.08, 0.18);
  const predictedDurationSec =
    input.baseDurationSec *
      (1 + fatigueAlpha * (input.setIndex - 1)) *
      (input.targetReps / input.baseReps) +
    (input.tempoHoldSec ?? 0);

  const roundedDuration = Math.round(predictedDurationSec * 10) / 10;
  return {
    predictedDurationSec: roundedDuration,
    promptAtElapsedSec: roundedDuration + (input.promptGraceSec ?? 4),
    fatigueAlpha,
  };
}

export interface FatigueObservation {
  readonly baseDurationSec: number;
  readonly setIndex: number;
  readonly actualDurationSec: number;
  readonly previousAlpha: number;
  readonly smoothing?: number;
}

export function updateFatigueAlpha(observation: FatigueObservation): number {
  if (observation.setIndex <= 1) return clamp(observation.previousAlpha, 0.08, 0.18);
  if (observation.baseDurationSec <= 0 || observation.actualDurationSec <= 0) {
    throw new Error('durations must be positive');
  }

  const observedAlpha =
    (observation.actualDurationSec / observation.baseDurationSec - 1) /
    (observation.setIndex - 1);
  const smoothing = clamp(observation.smoothing ?? 0.3, 0, 1);
  return clamp(
    observation.previousAlpha * (1 - smoothing) + observedAlpha * smoothing,
    0.08,
    0.18,
  );
}

