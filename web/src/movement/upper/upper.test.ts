import { describe, expect, it } from 'vitest';

import { ExercisePackSchema, movementSvgControls, regionIds, type MovementControlId } from '../../../../src/brain/index.ts';
import { controlsForFaults, glowFor, movementFaults } from '../glow.ts';
import { upperExercises, upperSvgIds, type UpperSvgId } from './exercises.ts';
import { upperFixtures } from './fixtures.ts';
import { upperMovements } from './index.ts';
import { showcasePhaseFor, upperControls, upperGlowSpots, upperPose, upperViewBox } from './model.ts';
import { depthOf, distance, project, rigPose, torsoOutline, type RigPose } from './rig.ts';

const allowed = (id: UpperSvgId): readonly MovementControlId[] => movementSvgControls[id];
const bones = [['shoulder', 'elbow'], ['elbow', 'wrist'], ['hip', 'knee'], ['knee', 'ankle']] as const;
const flat = (pose: RigPose) => [...Object.values(pose.mid), ...Object.values(pose.right), ...Object.values(pose.left)];

describe('registry', () => {
  it('registers a view for every upper-body SVG', () => {
    expect(Object.keys(upperMovements).sort()).toEqual([...upperSvgIds].sort());
  });

  it('draws exactly the controls the contract allows, in contract order', () => {
    for (const id of upperSvgIds) expect(upperControls(id), id).toEqual(allowed(id));
  });
});

describe('upperPose', () => {
  it('every allowed control bends the pose where it is shown', () => {
    for (const id of upperSvgIds) {
      for (const control of allowed(id)) {
        const phase = showcasePhaseFor(id, control);
        const neutral = upperPose(id, phase);
        const bent = upperPose(id, phase, [control]);
        const moved = Math.max(...flat(bent).map((point, index) => distance(point, flat(neutral)[index]!)));
        expect(moved, `${id}/${control}`).toBeGreaterThan(8);
      }
    }
  });

  it('hits both keyframes exactly and keeps bone lengths through the rep', () => {
    for (const id of upperSvgIds) {
      const spec = upperExercises[id];
      const start = upperPose(id, 0).right.grip;
      expect(distance(start, spec.start.grip), id).toBeLessThan(1e-9);
      const end = upperPose(id, 1).right.grip;
      expect(end.x).toBeCloseTo(spec.end.grip.x, 6);
      expect(end.y).toBeCloseTo(spec.end.grip.y, 6);
      for (const [a, b] of bones) {
        const lengths = [0, 0.5, 1].map((phase) => distance(upperPose(id, phase).right[a], upperPose(id, phase).right[b]));
        expect(Math.max(...lengths) - Math.min(...lengths), `${id} ${a}-${b}`).toBeLessThan(
          Math.abs(distance(spec.start[a], spec.start[b]) - distance(spec.end[a], spec.end[b])) + 1e-6,
        );
      }
    }
  });

  it('is left/right symmetric, deterministic, clamps phase and ignores repeats and foreign controls', () => {
    for (const id of upperSvgIds) {
      const controls = allowed(id);
      const pose = upperPose(id, 0.37, controls);
      for (const joint of ['shoulder', 'elbow', 'wrist', 'grip'] as const) {
        expect(pose.left[joint].x, `${id} ${joint}`).toBeCloseTo(-pose.right[joint].x, 9);
        expect(pose.left[joint].y).toBeCloseTo(pose.right[joint].y, 9);
      }
      expect(upperPose(id, 0.37, controls)).toEqual(pose);
      expect(upperPose(id, -1)).toEqual(upperPose(id, 0));
      expect(upperPose(id, Number.NaN)).toEqual(upperPose(id, 0));
      expect(upperPose(id, 0.6, [controls[0]!, controls[0]!])).toEqual(upperPose(id, 0.6, [controls[0]!]));
      expect(upperPose(id, 0.6, ['knees_cave'])).toEqual(upperPose(id, 0.6));
    }
  });

  it('shows each fault the way the coach describes it', () => {
    // Partial range never reaches the end of the rep.
    for (const id of upperSvgIds.filter((svg) => allowed(svg).includes('partial_range'))) {
      const full = upperPose(id, 1).right.grip;
      const half = upperPose(id, 1, ['partial_range']).right.grip;
      expect(distance(half, upperExercises[id].end.grip), id).toBeGreaterThan(20);
      expect(distance(half, full)).toBeGreaterThan(20);
    }
    // Leaning back moves the neck behind the hips; leaning forward moves it ahead.
    expect(upperPose('lat_pulldown', 1, ['torso_lean_back']).mid.neck.z).toBeLessThan(-30);
    expect(upperPose('seated_row', 1, ['torso_lean_back']).mid.neck.z).toBeLessThan(-30);
    expect(upperPose('triceps_pushdown', 0.5, ['lean_forward']).mid.neck.z).toBeGreaterThan(30);
    // Shrugs lift the shoulders toward the ears.
    for (const id of ['lat_pulldown', 'seated_row', 'shoulder_press', 'lateral_raise'] as const) {
      expect(upperPose(id, 1, ['shrug_shoulders']).right.shoulder.y, id).toBeLessThan(upperPose(id, 1).right.shoulder.y - 10);
    }
    // Flared elbows on the bench sit wider and level with the shoulders.
    const flared = upperPose('bench_press', 1, ['elbows_flare']).right;
    expect(flared.elbow.x).toBeGreaterThan(upperPose('bench_press', 1).right.elbow.x + 10);
    expect(Math.abs(flared.elbow.z - flared.shoulder.z)).toBeLessThan(10);
    // An arching back lifts the middle of the spine off the bench.
    expect(upperPose('bench_press', 1, ['lower_back_arches']).mid.spine.y).toBeLessThan(upperPose('bench_press', 1).mid.spine.y - 10);
    // Curl elbows drift forward of the shoulder.
    const curl = upperPose('biceps_curl', 1, ['elbows_forward']).right;
    expect(curl.elbow.z).toBeGreaterThan(curl.shoulder.z + 25);
    // Momentum swing peaks mid-rep and is gone at both ends.
    expect(upperPose('biceps_curl', 0, ['momentum_swing'])).toEqual(upperPose('biceps_curl', 0));
    expect(upperPose('biceps_curl', 0.5, ['momentum_swing']).mid.neck.z).toBeLessThan(-25);
  });

  it('moves the rep the right way', () => {
    expect(upperPose('lat_pulldown', 1).right.grip.y).toBeGreaterThan(upperPose('lat_pulldown', 0).right.grip.y + 100);
    expect(upperPose('seated_row', 1).right.elbow.z).toBeLessThan(upperPose('seated_row', 0).right.shoulder.z);
    expect(upperPose('bench_press', 1).right.grip.y).toBeGreaterThan(upperPose('bench_press', 0).right.grip.y + 60);
    expect(upperPose('shoulder_press', 1).right.grip.y).toBeLessThan(upperPose('shoulder_press', 0).right.grip.y - 80);
    expect(upperPose('lateral_raise', 1).right.elbow.y).toBeCloseTo(upperPose('lateral_raise', 1).right.shoulder.y, -1);
    expect(upperPose('biceps_curl', 1).right.grip.y).toBeLessThan(upperPose('biceps_curl', 0).right.grip.y - 100);
    expect(upperPose('triceps_pushdown', 1).right.grip.y).toBeGreaterThan(upperPose('triceps_pushdown', 0).right.grip.y + 100);
  });
});

describe('camera and framing', () => {
  it('puts the figure’s left side nearer the camera in side views', () => {
    const { camera } = upperExercises.seated_row;
    expect(depthOf(camera, { x: -40, y: 0, z: 0 })).toBeGreaterThan(depthOf(camera, { x: 40, y: 0, z: 0 }));
    expect(project(camera, { x: 0, y: 0, z: 100 }).x).toBeGreaterThan(project(camera, { x: 0, y: 0, z: 0 }).x);
  });

  it('frames every pose of the rep, faults included, without moving between frames', () => {
    for (const id of upperSvgIds) {
      const box = upperViewBox(id);
      expect(upperViewBox(id)).toBe(box);
      expect(box.width).toBeGreaterThanOrEqual(box.height);
      for (const phase of [0, 0.3, 0.7, 1]) {
        for (const point of flat(upperPose(id, phase, allowed(id))).map((joint) => project(upperExercises[id].camera, joint))) {
          expect(point.x, id).toBeGreaterThan(box.x);
          expect(point.x).toBeLessThan(box.x + box.width);
          expect(point.y).toBeGreaterThan(box.y);
          expect(point.y).toBeLessThan(box.y + box.height);
        }
      }
    }
  });

  it('outlines the torso as a finite closed ribbon from any angle', () => {
    for (const id of upperSvgIds) {
      const outline = torsoOutline(upperExercises[id].camera, upperPose(id, 0.5));
      expect(outline).toHaveLength(6);
      expect(outline.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)), id).toBe(true);
    }
  });
});

describe('fixtures and glow', () => {
  it('fixtures are valid packs with one fault per allowed control', () => {
    for (const id of upperSvgIds) {
      const pack = upperFixtures[id];
      expect(ExercisePackSchema.parse(pack)).toEqual(pack);
      expect(pack.movementSvg).toBe(id);
      expect(movementFaults(pack).map((fault) => fault.visual.control), id).toEqual(allowed(id));
    }
  });

  it('glows on the target regions, then moves to pressureMovesTo for each fault', () => {
    for (const id of upperSvgIds) {
      const pack = upperFixtures[id];
      expect(glowFor(pack, [])).toEqual({ kind: 'target', regions: pack.targetRegions, faultIds: [] });
      for (const fault of movementFaults(pack)) {
        const controls = controlsForFaults(pack, [fault.id]);
        const glow = glowFor(pack, controls);
        expect(glow.regions).toEqual(fault.visual.pressureMovesTo);
        const pose = upperPose(id, showcasePhaseFor(id, controls[0]), controls);
        expect(upperGlowSpots(id, glow.regions, pose).length).toBeGreaterThan(0);
      }
    }
  });

  it('places a spot for every region, follows the pose, and marks spots facing away', () => {
    const pose = upperPose('biceps_curl', 0.5);
    for (const region of regionIds) expect(upperGlowSpots('biceps_curl', [region], pose).length, region).toBeGreaterThan(0);
    // From the side, one lat faces the camera and the other is seen through the body.
    const lats = upperGlowSpots('seated_row', ['lats'], upperPose('seated_row', 0.5));
    expect(lats.map((spot) => spot.behind).sort()).toEqual([false, true]);
    // Front view: the chest faces the camera, the upper back does not.
    const front = upperPose('lateral_raise', 0.5);
    expect(upperGlowSpots('lateral_raise', ['chest.middle'], front)[0]!.behind).toBe(false);
    expect(upperGlowSpots('lateral_raise', ['upper_back'], front)[0]!.behind).toBe(true);
    // The shoulder glow rises with a shrug.
    const shrugged = upperGlowSpots('lat_pulldown', ['shoulders.front'], upperPose('lat_pulldown', 1, ['shrug_shoulders']))[1]!;
    const level = upperGlowSpots('lat_pulldown', ['shoulders.front'], upperPose('lat_pulldown', 1))[1]!;
    expect(shrugged.cy).toBeLessThan(level.cy - 8);
  });

  it('rigPose works from a raw spec too', () => {
    expect(rigPose(upperExercises.bench_press, 0.5)).toEqual(upperPose('bench_press', 0.5));
  });
});
