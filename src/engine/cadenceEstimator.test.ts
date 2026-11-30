import { describe, expect, it } from 'vitest';

import { predictCadence, updateFatigueAlpha } from './cadenceEstimator';

describe('predictCadence', () => {
  it('matches the PRD fatigue examples', () => {
    expect(
      predictCadence({
        baseDurationSec: 36,
        setIndex: 2,
        targetReps: 10,
        baseReps: 10,
      }).predictedDurationSec,
    ).toBe(40.3);

    expect(
      predictCadence({
        baseDurationSec: 36,
        setIndex: 3,
        targetReps: 10,
        baseReps: 10,
      }).predictedDurationSec,
    ).toBe(44.6);
  });

  it('adds deterministic hold time', () => {
    expect(
      predictCadence({
        baseDurationSec: 30,
        setIndex: 1,
        targetReps: 8,
        baseReps: 8,
        tempoHoldSec: 5,
      }).predictedDurationSec,
    ).toBe(35);
  });
});

describe('updateFatigueAlpha', () => {
  it('moves toward a slower observed set without leaving the allowed range', () => {
    expect(
      updateFatigueAlpha({
        baseDurationSec: 36,
        setIndex: 2,
        actualDurationSec: 42,
        previousAlpha: 0.12,
      }),
    ).toBeCloseTo(0.134, 3);
  });
});

