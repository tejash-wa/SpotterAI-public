import type { movementSvgControls } from '../../../../src/brain/index.ts';
import { add, mid3, v3, type Camera, type ControlEffect, type MachinePart, type Point3, type RigPose, type RigSpec, type Rotation } from './rig.ts';

// The seven upper-body movements (SPT-51) as data for the shared rig: two keyframes, a
// camera, the machine drawn around the figure, and how each allowed control bends the
// pose. Original, illustrative artwork; proportions are not a measurement of the user.

export const upperSvgIds = ['lat_pulldown', 'seated_row', 'bench_press', 'shoulder_press', 'lateral_raise', 'biceps_curl', 'triceps_pushdown'] as const;
export type UpperSvgId = (typeof upperSvgIds)[number];

/** Every control the contract allows for this SVG must have an effect (missing ones fail typecheck). */
type Effects<Id extends UpperSvgId> = Readonly<Record<(typeof movementSvgControls)[Id][number], ControlEffect>>;

/** What the renderer needs from any upper-body exercise. */
export interface DrawnExercise extends RigSpec {
  readonly id: UpperSvgId;
  readonly camera: Camera;
  /** Floor height (y) and where along z to centre the floor shadow. */
  readonly floor: { readonly y: number; readonly z: number };
  /** Words for the scrubber: rep start, between, rep end. */
  readonly phaseWords: { readonly start: string; readonly moving: string; readonly end: string };
  readonly machine: (pose: RigPose) => readonly MachinePart[];
}

export interface UpperExercise<Id extends UpperSvgId = UpperSvgId> extends DrawnExercise {
  readonly id: Id;
  readonly effects: Effects<Id>;
}

// ── Shared body positions ───────────────────────────────────────────────────

const torsoUpright = {
  pelvis: v3(0, 0, 0), spine: v3(0, -62, 2), neck: v3(0, -128, 0), head: v3(0, -166, 4), shoulder: v3(40, -120, 0),
} as const;
const seatedLegs = { hip: v3(18, 4, 4), knee: v3(20, 4, 82), ankle: v3(20, 80, 88), toe: v3(22, 86, 110) } as const;
const standingLegs = { hip: v3(18, 4, 0), knee: v3(20, 80, 8), ankle: v3(20, 158, 0), toe: v3(22, 164, 22) } as const;

const leanBack = (deg: number): readonly Rotation[] => [{ pivot: 'pelvis', subtree: 'spine', axis: 'x', deg }];
const shrug: ControlEffect = { move: { shoulder: v3(0, -14, 0) }, weight: 'always', showAt: 1 };
const partial = (range: number): ControlEffect => ({ range, showAt: 1 });

const grips = (pose: RigPose) => ({ left: pose.left.grip, right: pose.right.grip, centre: mid3(pose.left.grip, pose.right.grip) });
const widen = (point: Point3, dx: number): Point3 => add(point, v3(dx, 0, 0));

/** A dumbbell in one hand, its handle along `axis`. */
function dumbbell(grip: Point3, axis: 'x' | 'z', layer: MachinePart['layer']): MachinePart[] {
  const half = axis === 'x' ? v3(15, 0, 0) : v3(0, 0, 15);
  const a = add(grip, half);
  const b = add(grip, v3(-half.x, 0, -half.z));
  return [
    { kind: 'handle', from: a, to: b, layer },
    { kind: 'plate', at: a, r: 10, layer },
    { kind: 'plate', at: b, r: 10, layer },
  ];
}

const sideDumbbells = (pose: RigPose, axis: 'x' | 'z'): MachinePart[] => [
  ...dumbbell(pose.left.grip, axis, 'hand-left'),
  ...dumbbell(pose.right.grip, axis, 'hand-right'),
];

/** A flat bench seat along z with a post to the floor. */
const seat = (y: number, z0: number, z1: number, floorY: number): MachinePart[] => [
  { kind: 'steel', from: v3(0, y + 10, (z0 + z1) / 2), to: v3(0, floorY, (z0 + z1) / 2), layer: 'back' },
  { kind: 'seat', from: v3(0, y, z0), to: v3(0, y, z1), layer: 'back' },
];

// ── The seven movements ─────────────────────────────────────────────────────

const latPulldown: UpperExercise<'lat_pulldown'> = {
  id: 'lat_pulldown',
  camera: { yawDeg: 58, drop: 0.16 },
  floor: { y: 92, z: 20 },
  phaseWords: { start: 'Arms up', moving: 'Pulling', end: 'Bar at chest' },
  start: { ...torsoUpright, ...seatedLegs, elbow: v3(62, -180, 4), wrist: v3(76, -244, 8), grip: v3(78, -256, 8) },
  end: { ...torsoUpright, ...seatedLegs, elbow: v3(64, -66, -20), wrist: v3(78, -118, 14), grip: v3(78, -128, 16) },
  effects: {
    torso_lean_back: { rotate: leanBack(24), weight: 'phase', showAt: 1 },
    pull_with_hands: { rotate: [{ pivot: 'shoulder', subtree: 'elbow', axis: 'x', deg: 38 }], weight: 'phase', showAt: 1 },
    shrug_shoulders: shrug,
    partial_range: partial(0.45),
  },
  machine: (pose) => {
    const { left, right, centre } = grips(pose);
    return [
      { kind: 'steel', from: v3(0, 92, -74), to: v3(0, -312, -74), layer: 'back' },
      { kind: 'steel', from: v3(0, -312, -74), to: v3(0, -312, 14), layer: 'back' },
      { kind: 'pulley', at: v3(0, -304, 14), r: 8, layer: 'back' },
      { kind: 'cable', from: v3(0, -304, 14), to: centre, layer: 'back' },
      ...seat(20, -28, 40, 92),
      { kind: 'pad', from: v3(-36, -16, 80), to: v3(36, -16, 80), layer: 'front' },
      { kind: 'bar', from: widen(left, -26), to: widen(right, 26), layer: 'front' },
    ];
  },
};

const seatedRow: UpperExercise<'seated_row'> = {
  id: 'seated_row',
  camera: { yawDeg: 72, drop: 0.16 },
  floor: { y: 92, z: 70 },
  phaseWords: { start: 'Arms forward', moving: 'Rowing', end: 'Handle at stomach' },
  start: {
    ...torsoUpright, hip: v3(18, 4, 4), knee: v3(22, -34, 74), ankle: v3(22, 26, 126), toe: v3(22, 12, 146),
    elbow: v3(30, -110, 62), wrist: v3(14, -98, 128), grip: v3(9, -96, 140),
  },
  end: {
    ...torsoUpright, hip: v3(18, 4, 4), knee: v3(22, -34, 74), ankle: v3(22, 26, 126), toe: v3(22, 12, 146),
    elbow: v3(44, -70, -36), wrist: v3(16, -62, 26), grip: v3(10, -60, 38),
  },
  effects: {
    torso_lean_back: { rotate: leanBack(22), weight: 'phase', showAt: 1 },
    pull_with_hands: { rotate: [{ pivot: 'shoulder', subtree: 'elbow', axis: 'x', deg: 36 }], weight: 'phase', showAt: 1 },
    shrug_shoulders: { ...shrug, weight: 'phase' },
    back_rounds: { rotate: leanBack(-20), nudge: { spine: v3(0, 2, -14) }, weight: 'early', showAt: 0 },
  },
  machine: (pose) => {
    const { left, right, centre } = grips(pose);
    return [
      { kind: 'steel', from: v3(0, 92, 214), to: v3(0, -70, 214), layer: 'back' },
      { kind: 'pulley', at: v3(0, -48, 208), r: 9, layer: 'back' },
      { kind: 'cable', from: v3(0, -48, 208), to: centre, layer: 'back' },
      { kind: 'steel', from: v3(0, 92, -60), to: v3(0, 26, -60), layer: 'back' },
      { kind: 'seat', from: v3(0, 22, -64), to: v3(0, 22, 96), layer: 'back' },
      { kind: 'pad', from: v3(0, -26, 154), to: v3(0, 50, 154), layer: 'back' },
      { kind: 'handle', from: left, to: right, layer: 'front' },
    ];
  },
};

// Lying on the bench: the body runs along z with the head toward −z; −y is toward the ceiling.
const lying = {
  pelvis: v3(0, -18, 70), spine: v3(0, -22, 10), neck: v3(0, -20, -58), head: v3(0, -28, -94), shoulder: v3(40, -16, -50),
  hip: v3(18, -16, 74), knee: v3(22, -6, 150), ankle: v3(26, 66, 162), toe: v3(28, 72, 184),
} as const;

const benchPress: UpperExercise<'bench_press'> = {
  id: 'bench_press',
  camera: { yawDeg: 68, drop: 0.16 },
  floor: { y: 76, z: 20 },
  phaseWords: { start: 'Arms locked', moving: 'Lowering', end: 'Bar at chest' },
  start: { ...lying, elbow: v3(49, -80, -46), wrist: v3(58, -146, -42), grip: v3(58, -156, -42) },
  end: { ...lying, elbow: v3(90, -8, -16), wrist: v3(60, -60, -28), grip: v3(58, -70, -28) },
  effects: {
    elbows_flare: { nudge: { elbow: v3(16, 0, -30) }, weight: 'phase', showAt: 1 },
    shoulder_blades_lift: { move: { shoulder: v3(0, -14, -4) }, weight: 'always', showAt: 0 },
    lower_back_arches: { nudge: { spine: v3(0, -18, 0), pelvis: v3(0, -6, 0) }, weight: 'always', showAt: 1 },
    partial_range: partial(0.5),
  },
  machine: (pose) => {
    const { left, right } = grips(pose);
    const far = widen(right, 52);
    const near = widen(left, -52);
    return [
      { kind: 'steel', from: v3(-74, 76, -116), to: v3(-74, -168, -116), layer: 'back' },
      { kind: 'steel', from: v3(74, 76, -116), to: v3(74, -168, -116), layer: 'back' },
      { kind: 'steel', from: v3(0, 76, -92), to: v3(0, 12, -92), layer: 'back' },
      { kind: 'steel', from: v3(0, 76, 76), to: v3(0, 12, 76), layer: 'back' },
      { kind: 'seat', from: v3(0, 4, -122), to: v3(0, 4, 100), layer: 'back' },
      { kind: 'plate', at: far, r: 28, layer: 'back' },
      { kind: 'bar', from: widen(left, -70), to: widen(right, 70), layer: 'front' },
      { kind: 'plate', at: near, r: 28, layer: 'front' },
    ];
  },
};

const shoulderPress: UpperExercise<'shoulder_press'> = {
  id: 'shoulder_press',
  camera: { yawDeg: 34, drop: 0.18 },
  floor: { y: 92, z: 20 },
  phaseWords: { start: 'Hands at shoulders', moving: 'Pressing', end: 'Arms overhead' },
  start: { ...torsoUpright, ...seatedLegs, elbow: v3(80, -78, 12), wrist: v3(78, -142, 16), grip: v3(78, -152, 16) },
  end: { ...torsoUpright, ...seatedLegs, elbow: v3(60, -182, 6), wrist: v3(50, -246, 8), grip: v3(48, -256, 8) },
  effects: {
    lower_back_arches: { rotate: leanBack(12), nudge: { spine: v3(0, 0, 16) }, weight: 'phase', showAt: 1 },
    elbows_flare: { nudge: { elbow: v3(14, 0, -18) }, weight: 'early', showAt: 0 },
    shrug_shoulders: { ...shrug, weight: 'phase' },
    partial_range: partial(0.5),
  },
  machine: (pose) => [
    ...seat(22, -28, 44, 92),
    { kind: 'pad', from: v3(0, 4, -32), to: v3(0, -146, -36), layer: 'back' },
    ...sideDumbbells(pose, 'x'),
  ],
};

const lateralRaise: UpperExercise<'lateral_raise'> = {
  id: 'lateral_raise',
  camera: { yawDeg: 14, drop: 0.2 },
  floor: { y: 168, z: 10 },
  phaseWords: { start: 'Arms down', moving: 'Raising', end: 'Arms at shoulder height' },
  start: { ...torsoUpright, ...standingLegs, elbow: v3(46, -58, 8), wrist: v3(50, 6, 14), grip: v3(51, 16, 16) },
  end: { ...torsoUpright, ...standingLegs, elbow: v3(100, -124, 10), wrist: v3(164, -118, 16), grip: v3(176, -116, 16) },
  effects: {
    momentum_swing: { rotate: leanBack(15), move: { knee: v3(0, -4, 10) }, weight: 'mid', showAt: 0.5 },
    shrug_shoulders: { ...shrug, weight: 'phase' },
    wrists_bend: { rotate: [{ pivot: 'elbow', subtree: 'wrist', axis: 'z', deg: -30 }], weight: 'phase', showAt: 1 },
    partial_range: partial(0.5),
  },
  machine: (pose) => sideDumbbells(pose, 'z'),
};

const bicepsCurl: UpperExercise<'biceps_curl'> = {
  id: 'biceps_curl',
  camera: { yawDeg: 64, drop: 0.16 },
  floor: { y: 168, z: 10 },
  phaseWords: { start: 'Arms long', moving: 'Curling', end: 'Weights up' },
  start: { ...torsoUpright, ...standingLegs, elbow: v3(42, -58, 4), wrist: v3(42, 6, 10), grip: v3(42, 16, 12) },
  end: { ...torsoUpright, ...standingLegs, elbow: v3(42, -58, 8), wrist: v3(42, -104, 54), grip: v3(42, -112, 62) },
  effects: {
    momentum_swing: { rotate: leanBack(15), weight: 'mid', showAt: 0.5 },
    elbows_forward: { rotate: [{ pivot: 'shoulder', subtree: 'elbow', axis: 'x', deg: 32 }], weight: 'phase', showAt: 1 },
    wrists_bend: { rotate: [{ pivot: 'wrist', subtree: 'grip', axis: 'x', deg: 80 }], weight: 'phase', showAt: 1 },
    partial_range: partial(0.5),
  },
  machine: (pose) => sideDumbbells(pose, 'x'),
};

const tricepsPushdown: UpperExercise<'triceps_pushdown'> = {
  id: 'triceps_pushdown',
  camera: { yawDeg: 62, drop: 0.16 },
  floor: { y: 168, z: 50 },
  phaseWords: { start: 'Hands at chest', moving: 'Pushing', end: 'Arms straight' },
  start: { ...torsoUpright, ...standingLegs, elbow: v3(40, -60, 8), wrist: v3(30, -102, 58), grip: v3(26, -108, 66) },
  end: { ...torsoUpright, ...standingLegs, elbow: v3(40, -60, 8), wrist: v3(34, 4, 20), grip: v3(32, 14, 22) },
  effects: {
    elbows_flare: { nudge: { elbow: v3(24, -4, 0) }, weight: 'always', showAt: 0.5 },
    elbows_forward: { rotate: [{ pivot: 'shoulder', subtree: 'elbow', axis: 'x', deg: 30 }], weight: 'always', showAt: 0.6 },
    lean_forward: { rotate: leanBack(-24), weight: 'always', showAt: 0.5 },
    partial_range: partial(0.5),
  },
  machine: (pose) => {
    const { left, right, centre } = grips(pose);
    return [
      { kind: 'steel', from: v3(0, 168, 124), to: v3(0, -256, 124), layer: 'back' },
      { kind: 'pulley', at: v3(0, -244, 110), r: 9, layer: 'back' },
      { kind: 'cable', from: v3(0, -244, 110), to: centre, layer: 'back' },
      { kind: 'bar', from: widen(left, -16), to: widen(right, 16), layer: 'front' },
    ];
  },
};

export const upperExercises: { readonly [Id in UpperSvgId]: UpperExercise<Id> } = {
  lat_pulldown: latPulldown,
  seated_row: seatedRow,
  bench_press: benchPress,
  shoulder_press: shoulderPress,
  lateral_raise: lateralRaise,
  biceps_curl: bicepsCurl,
  triceps_pushdown: tricepsPushdown,
};
