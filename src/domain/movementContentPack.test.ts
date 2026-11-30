import { describe, expect, it } from 'vitest';

import {
  ExerciseSignalSchema,
  MovementContentPackSchema,
  evaluatePoseEmphasis,
  rankActionFamilies,
  seatedPecFlyContentPack,
} from './movementContentPack';

describe('bounded movement content pack', () => {
  it('is versioned, sourced, first-party for artwork and explicit about unknown setup', () => {
    expect(seatedPecFlyContentPack.version).toBe(1);
    expect(seatedPecFlyContentPack.exercise.setupUnknowns.length).toBeGreaterThan(0);
    expect(seatedPecFlyContentPack.evidence.find(({ id }) => id === 'spotter-pec-fly-artwork')?.usage).toBe('first_party');
    expect(seatedPecFlyContentPack.unsupportedCombination.result).toBe('unknown');
  });

  it('returns a qualitative reference emphasis only inside the supported pose tolerance', () => {
    expect(evaluatePoseEmphasis(seatedPecFlyContentPack, {
      phaseId: 'moving',
      joints: [{ jointId: 'left_elbow', x: 0.36, y: 0.55 }, { jointId: 'right_wrist', x: 0.63, y: 0.71 }],
    })).toMatchObject({
      status: 'supported', mappingId: 'reference-horizontal-fly',
      regions: [{ regionId: 'chest', level: 'primary' }, { regionId: 'shoulders', level: 'secondary' }],
    });
    expect(evaluatePoseEmphasis(seatedPecFlyContentPack, {
      phaseId: 'moving', joints: [{ jointId: 'left_elbow', x: 0.43, y: 0.62 }],
    })).toEqual({ status: 'unknown', message: seatedPecFlyContentPack.unsupportedCombination.message });
  });

  it('separates safe drag bounds from claims that a pose is correct', () => {
    expect(evaluatePoseEmphasis(seatedPecFlyContentPack, {
      phaseId: 'open', joints: [{ jointId: 'left_wrist', x: 0.7, y: 0.67 }],
    })).toMatchObject({ status: 'constraint_violation', jointId: 'left_wrist' });
  });

  it('keeps illustrated emphasis, felt sensation and pain as different signals', () => {
    expect(ExerciseSignalSchema.parse({ kind: 'illustrated_emphasis', mappingId: 'reference-horizontal-fly' }).kind).toBe('illustrated_emphasis');
    expect(ExerciseSignalSchema.parse({ kind: 'felt_region', regionId: 'triceps', side: 'left', view: 'back' }).kind).toBe('felt_region');
    expect(ExerciseSignalSchema.parse({ kind: 'pain', userWords: 'sharp pain', regionId: 'shoulders' }).kind).toBe('pain');
  });

  it('uses explicit outcomes to rank only supported action families', () => {
    const ranked = rankActionFamilies(seatedPecFlyContentPack, [
      { actionFamilyId: 'soft_elbows', outcome: 'still_off', occurredAtMs: 1 },
      { actionFamilyId: 'neutral_wrists', outcome: 'helpful', occurredAtMs: 2 },
      { actionFamilyId: 'invented_action', outcome: 'helpful', occurredAtMs: 3 },
    ]);
    expect(ranked.map(({ action }) => action.id)).toEqual(['neutral_wrists', 'controlled_fly_arc', 'soft_elbows']);
    expect(ranked.map(({ score }) => score)).toEqual([2, 0, -1]);
  });

  it('rejects content packs whose mappings cite missing evidence', () => {
    const invalid = structuredClone(seatedPecFlyContentPack);
    invalid.emphasisMappings[0]!.evidenceIds = ['missing-source'];
    expect(MovementContentPackSchema.safeParse(invalid).success).toBe(false);
  });

  it('rejects visual directives that reference geometry outside their content pack', () => {
    const invalid = structuredClone(seatedPecFlyContentPack);
    invalid.actionFamilies[0]!.visualDirective!.jointIds = ['invented_joint'];
    expect(MovementContentPackSchema.safeParse(invalid).success).toBe(false);
  });
});
