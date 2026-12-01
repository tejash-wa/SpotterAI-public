import { describe, expect, it } from 'vitest';

import { movementSvgControls, regionIds } from '../../../../src/brain/index.ts';
import { controlsForFaults, glowFor, movementFaults } from '../glow.ts';
import { lowerFixtures } from './fixtures.ts';
import { kneeInset, limbs, lowerExercises, lowerPose, lowerSvgIds, phaseName, solve, type LowerPose, type Point2 } from './rig.ts';
import { lowerGlowSpots } from './spots.ts';

const dist = (a: Point2, b: Point2) => Math.hypot(a.x - b.x, a.y - b.y);
/** Interior knee angle in degrees (180 = straight). */
const kneeAngle = (pose: LowerPose) => {
  const a = { x: pose.hip.x - pose.knee.x, y: pose.hip.y - pose.knee.y };
  const b = { x: pose.ankle.x - pose.knee.x, y: pose.ankle.y - pose.knee.y };
  return Math.acos((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y))) * 180 / Math.PI;
};
const inView = (q: Point2) => q.x >= 0 && q.x <= 360 && q.y >= 0 && q.y <= 360;

describe('solve', () => {
  it('keeps both limb lengths and bends the knee forward', () => {
    const { mid, end } = solve({ x: 180, y: 160 }, { x: 190, y: 300 }, 74, 70, -1);
    expect(dist({ x: 180, y: 160 }, mid)).toBeCloseTo(74, 6);
    expect(dist(mid, end)).toBeCloseTo(70, 6);
    expect(mid.x).toBeGreaterThan(185);
  });

  it('clamps an unreachable target to a straight limb', () => {
    const { end } = solve({ x: 0, y: 0 }, { x: 0, y: 400 }, 74, 70, -1);
    expect(end.y).toBeCloseTo(144, 6);
  });
});

describe('lowerPose', () => {
  it('covers every lower-body SVG id in the contract', () => {
    expect([...lowerSvgIds].sort()).toEqual(['hip_thrust', 'leg_curl', 'leg_extension', 'leg_press', 'squat']);
  });

  it('keeps thigh and shin lengths and stays in view through the rep', () => {
    for (const id of lowerSvgIds) {
      for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
        const pose = lowerPose(id, phase);
        expect(dist(pose.hip, pose.knee), `${id} thigh @${phase}`).toBeCloseTo(limbs.thigh, 3);
        expect(dist(pose.knee, pose.ankle), `${id} shin @${phase}`).toBeCloseTo(limbs.shin, 3);
        for (const point of [pose.hip, pose.knee, pose.ankle, pose.shoulder, pose.head, pose.hand, pose.toe]) {
          expect(inView(point), `${id} @${phase}`).toBe(true);
        }
      }
    }
  });

  it('actually moves the working joint through the rep', () => {
    // The hip thrust is a hip movement: the knee barely changes while the hips rise.
    expect(lowerPose('hip_thrust', 0).hip.y - lowerPose('hip_thrust', 1).hip.y).toBeGreaterThan(50);
    for (const id of lowerSvgIds.filter((other) => other !== 'hip_thrust')) {
      expect(Math.abs(kneeAngle(lowerPose(id, 0)) - kneeAngle(lowerPose(id, 1))), id).toBeGreaterThan(40);
    }
  });

  it('clamps phase, ignores repeats and is deterministic', () => {
    for (const id of lowerSvgIds) {
      expect(lowerPose(id, -1)).toEqual(lowerPose(id, 0));
      expect(lowerPose(id, Number.NaN)).toEqual(lowerPose(id, 0));
      expect(lowerPose(id, 3)).toEqual(lowerPose(id, 1));
    }
    expect(lowerPose('squat', 0.4, ['heels_lift', 'heels_lift'])).toEqual(lowerPose('squat', 0.4, ['heels_lift']));
  });

  it('bends the pose for every allowed control, at its showcase phase and mid-rep', () => {
    for (const id of lowerSvgIds) {
      for (const control of movementSvgControls[id]) {
        const showcase = lowerExercises[id].showcase[control];
        expect(showcase, `${id}/${control} showcase`).toBeDefined();
        for (const phase of [showcase!, 0.5]) {
          expect(lowerPose(id, phase, [control]), `${id}/${control} @${phase}`).not.toEqual(lowerPose(id, phase));
        }
      }
    }
  });

  it('shows each fault the way the coach describes it', () => {
    const base = (id: Parameters<typeof lowerPose>[0], phase: number) => lowerPose(id, phase);
    expect(lowerPose('squat', 1, ['knees_cave']).kneeIn).toBeGreaterThan(0.9);
    expect(lowerPose('squat', 1, ['heels_lift']).heel.y).toBeLessThan(base('squat', 1).heel.y - 10);
    expect(lowerPose('squat', 1, ['back_rounds']).spineBend).toBeGreaterThan(10);
    expect(lowerPose('squat', 1, ['lean_forward']).shoulder.y).toBeGreaterThan(base('squat', 1).shoulder.y + 10);
    expect(lowerPose('leg_press', 1, ['hips_lift_off']).hip.y).toBeLessThan(base('leg_press', 1).hip.y - 5);
    expect(kneeAngle(lowerPose('leg_press', 1, ['partial_range']))).toBeGreaterThan(kneeAngle(base('leg_press', 1)) + 30);
    expect(kneeAngle(lowerPose('leg_press', 0, ['lock_out_hard']))).toBeGreaterThan(kneeAngle(base('leg_press', 0)));
    expect(kneeAngle(lowerPose('leg_extension', 1, ['partial_range']))).toBeLessThan(kneeAngle(base('leg_extension', 1)) - 30);
    expect(lowerPose('leg_extension', 1, ['hips_lift_off']).hip.y).toBeLessThan(base('leg_extension', 1).hip.y - 10);
    expect(lowerPose('leg_extension', 1, ['momentum_swing']).shoulder.x).toBeLessThan(base('leg_extension', 1).shoulder.x - 10);
    expect(lowerPose('leg_curl', 1, ['hips_lift_off']).hip.y).toBeLessThan(base('leg_curl', 1).hip.y - 10);
    expect(lowerPose('leg_curl', 1, ['momentum_swing']).shoulder.y).toBeLessThan(base('leg_curl', 1).shoulder.y - 10);
    expect(kneeAngle(lowerPose('leg_curl', 1, ['partial_range']))).toBeGreaterThan(kneeAngle(base('leg_curl', 1)) + 40);
    expect(lowerPose('hip_thrust', 1, ['lower_back_arches']).hip.y).toBeLessThan(base('hip_thrust', 1).hip.y - 10);
    expect(lowerPose('hip_thrust', 1, ['partial_range']).hip.y).toBeGreaterThan(base('hip_thrust', 1).hip.y + 20);
  });

  it('names the phase for the scrubber', () => {
    expect(phaseName('squat', 0)).toBe('Standing');
    expect(phaseName('squat', 1)).toBe('Bottom');
    expect(phaseName('leg_curl', 0.5)).toBe('Moving');
  });

  it('caves the inset knees toward the midline only when knees cave', () => {
    const straight = kneeInset(0);
    const caved = kneeInset(1);
    expect(straight.knees[1].x - straight.knees[0].x).toBeCloseTo(straight.feet[1].x - straight.feet[0].x);
    expect(caved.knees[1].x - caved.knees[0].x).toBeLessThan(straight.knees[1].x - straight.knees[0].x - 20);
    for (const id of lowerSvgIds) {
      const caves = (movementSvgControls[id] as readonly string[]).includes('knees_cave');
      expect(lowerExercises[id].inset !== undefined, id).toBe(caves);
    }
  });
});

describe('glow on the side view', () => {
  it('uses the shared glow model on the fixture packs', () => {
    for (const id of lowerSvgIds) {
      const pack = lowerFixtures[id];
      expect(pack.movementSvg).toBe(id);
      expect(glowFor(pack, [])).toEqual({ kind: 'target', regions: pack.targetRegions, faultIds: [] });
      expect(new Set(movementFaults(pack).map((fault) => fault.visual.control))).toEqual(new Set(movementSvgControls[id]));
      for (const fault of movementFaults(pack)) {
        expect(controlsForFaults(pack, [fault.id])).toEqual([fault.visual.control]);
        expect(glowFor(pack, [fault.visual.control]).regions).toEqual(fault.visual.pressureMovesTo);
      }
    }
  });

  it('places a spot for every region, inside the view', () => {
    for (const id of lowerSvgIds) {
      const pose = lowerPose(id, 0.5);
      for (const region of regionIds) {
        const spots = lowerGlowSpots([region], pose);
        expect(spots.length, `${id}/${region}`).toBeGreaterThan(0);
        for (const spot of spots) expect(inView({ x: spot.cx, y: spot.cy }), `${id}/${region}`).toBe(true);
      }
    }
  });

  it('puts quads on the front of the thigh and hamstrings on the back', () => {
    // Squat at the bottom: thigh points forward, quads on top, hamstrings underneath.
    const pose = lowerPose('squat', 1);
    const [quads] = lowerGlowSpots(['quads'], pose);
    const [hams] = lowerGlowSpots(['hamstrings'], pose);
    expect(quads!.cy).toBeLessThan(hams!.cy);
    // Face-down leg curl: quads face the bench (below), hamstrings face up.
    const curl = lowerPose('leg_curl', 0);
    expect(lowerGlowSpots(['quads'], curl)[0]!.cy).toBeGreaterThan(lowerGlowSpots(['hamstrings'], curl)[0]!.cy);
  });

  it('moves the glow with the pose', () => {
    const at0 = lowerGlowSpots(['glutes'], lowerPose('hip_thrust', 0))[0]!;
    const at1 = lowerGlowSpots(['glutes'], lowerPose('hip_thrust', 1))[0]!;
    expect(at1.cy).toBeLessThan(at0.cy - 30);
    const lifted = lowerGlowSpots(['lower_back'], lowerPose('leg_press', 1, ['hips_lift_off']))[0]!;
    expect(lifted).not.toEqual(lowerGlowSpots(['lower_back'], lowerPose('leg_press', 1))[0]);
  });
});
