import { describe, expect, it } from 'vitest';

import { movementSvgControls, packById, regionIds, type ExercisePack } from '../../../src/brain/index.ts';
import { controlsForFaults, glowFor, glowSpots, movementFaults } from './glow.ts';
import { cycleForPhase, pecFlyPose, phaseAtCycle, project } from './pose.ts';

const pecFly = packById('seated-pec-fly')!;

/** The seed pack plus a voice-only fault and an extra visual fault, as SPT-44 may add. */
const extendedPack: ExercisePack = {
  ...pecFly,
  faults: [
    ...pecFly.faults,
    { ...pecFly.faults[0]!, id: 'voice_only', visual: undefined } as unknown as ExercisePack['faults'][number],
    { ...pecFly.faults[0]!, id: 'elbows_sag', name: 'Elbows sag', visual: { control: 'elbows_drop', pressureMovesTo: ['biceps', 'shoulders.front'] } },
  ],
};

const rightGrip = (phase: number, controls: Parameters<typeof pecFlyPose>[1] = []) => {
  const { wrist, hand } = pecFlyPose(phase, controls).right;
  return { x: (wrist.x + hand.x) / 2, z: (wrist.z + hand.z) / 2 };
};

describe('pecFlyPose', () => {
  it('opens with elbows in line with the shoulders and closes with the hands meeting in front', () => {
    const open = pecFlyPose(0);
    expect(open.right.elbow.z).toBeCloseTo(open.right.shoulder.z, 5);
    expect(open.right.elbow.x).toBeGreaterThan(open.right.shoulder.x);

    const together = rightGrip(1);
    expect(together.x).toBeCloseTo(6, 1);
    expect(together.z).toBeGreaterThan(60);
  });

  it('is left/right symmetric and deterministic', () => {
    const pose = pecFlyPose(0.37, ['elbows_drop']);
    expect(pose.left.wrist.x).toBeCloseTo(-pose.right.wrist.x, 9);
    expect(pose.left.wrist.z).toBeCloseTo(pose.right.wrist.z, 9);
    expect(pecFlyPose(0.37, ['elbows_drop'])).toEqual(pose);
  });

  it('clamps phase and treats repeated controls once', () => {
    expect(pecFlyPose(-2)).toEqual(pecFlyPose(0));
    expect(pecFlyPose(Number.NaN)).toEqual(pecFlyPose(0));
    expect(pecFlyPose(1, ['wrists_bend', 'wrists_bend'])).toEqual(pecFlyPose(1, ['wrists_bend']));
  });

  it('bends the pose for every pec-fly control', () => {
    for (const control of movementSvgControls.pec_fly) {
      const phase = control === 'elbows_behind_body' ? 0 : 1;
      expect(pecFlyPose(phase, [control]), control).not.toEqual(pecFlyPose(phase));
    }
  });

  it('shows each seed fault the way the coach describes it', () => {
    expect(pecFlyPose(0, ['elbows_behind_body']).right.elbow.z).toBeLessThan(-30);
    const rolled = pecFlyPose(1, ['shoulders_roll_forward']).right.shoulder;
    expect(rolled.z).toBeGreaterThan(pecFlyPose(1).right.shoulder.z + 10);
    expect(pecFlyPose(0.5, ['elbows_drop']).right.elbow.y).toBeGreaterThan(pecFlyPose(0.5).right.elbow.y + 20);
    expect(pecFlyPose(1, ['shoulder_blades_lift']).right.shoulder.y).toBeLessThan(-10);
  });
});

describe('cycle timing', () => {
  it('loops open → together → open and inverts on the closing half', () => {
    expect(phaseAtCycle(0)).toBeCloseTo(0);
    expect(phaseAtCycle(0.5)).toBeCloseTo(1);
    expect(phaseAtCycle(1.25)).toBeCloseTo(0.5);
    for (const phase of [0, 0.2, 0.5, 0.9, 1]) expect(phaseAtCycle(cycleForPhase(phase))).toBeCloseTo(phase);
  });

  it('projects nearer points lower on screen', () => {
    expect(project({ x: 0, y: 0, z: 40 }).y).toBeGreaterThan(project({ x: 0, y: 0, z: 0 }).y);
  });
});

describe('glow', () => {
  it('glows on the target regions when no fault is active', () => {
    expect(glowFor(pecFly, [])).toEqual({ kind: 'target', regions: ['chest.middle'], faultIds: [] });
  });

  it('moves to pressureMovesTo for each seed fault', () => {
    for (const fault of movementFaults(pecFly)) {
      const glow = glowFor(pecFly, [fault.visual.control]);
      expect(glow).toEqual({ kind: 'fault', regions: fault.visual.pressureMovesTo, faultIds: [fault.id] });
    }
  });

  it('unions regions of several active faults without repeats', () => {
    const glow = glowFor(pecFly, ['shoulders_roll_forward', 'elbows_behind_body']);
    expect(glow.regions).toEqual(['shoulders.front', 'shoulders.rear']);
    expect(glow.faultIds).toEqual(['shoulders_roll_forward', 'elbows_behind_body']);
  });

  it('reads controls from data, skipping voice-only and unknown faults', () => {
    expect(movementFaults(extendedPack).map((fault) => fault.id))
      .toEqual([...pecFly.faults.filter((fault) => fault.visual).map((fault) => fault.id), 'elbows_sag']);
    expect(controlsForFaults(extendedPack, ['elbows_sag', 'voice_only', 'nope'])).toEqual(['elbows_drop']);
    expect([...glowFor(extendedPack, ['elbows_drop']).regions].sort()).toEqual(['biceps', 'shoulders.front']);
  });

  it('places a spot for every region and follows the pose', () => {
    const pose = pecFlyPose(0.5);
    for (const region of regionIds) expect(glowSpots([region], pose).length, region).toBeGreaterThan(0);
    const [left, right] = glowSpots(['shoulders.front'], pose);
    expect(left!.cx).toBeLessThan(180);
    expect(right!.cx).toBeGreaterThan(180);
    const rolled = glowSpots(['shoulders.front'], pecFlyPose(0.5, ['shoulders_roll_forward']))[1]!;
    expect(rolled.cy).toBeGreaterThan(right!.cy);
    expect(glowSpots(['shoulders.rear'], pose).every((spot) => spot.behind)).toBe(true);
  });
});
