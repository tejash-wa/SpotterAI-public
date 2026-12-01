import type { MovementControlId } from '../../../src/brain/index.ts';

// Pure pose model for the pec-fly movement figure (SPT-46).
//
// The figure lives in a small 3D space so a horizontal arm sweep reads clearly from a
// slightly raised front camera: x is to the figure's left/right, y points down, z points
// toward the viewer. The origin is the top of the sternum, level with the shoulders.
// Numbers are illustrative proportions, not a measurement of the user.

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }
export interface Point2 { readonly x: number; readonly y: number }

export interface ArmPose {
  readonly shoulder: Point3;
  readonly elbow: Point3;
  readonly wrist: Point3;
  /** Knuckles; the handle sits between wrist and knuckles. */
  readonly hand: Point3;
}

export interface PecFlyPose {
  /** 0 = handles open, 1 = handles together. */
  readonly phase: number;
  readonly head: Point3;
  readonly neck: Point3;
  readonly hips: Point3;
  readonly left: ArmPose;
  readonly right: ArmPose;
  /** Upper-arm sweep angle in degrees: 0 = in line with the shoulders, 90 = straight ahead. */
  readonly sweepDeg: number;
}

const DEG = Math.PI / 180;

export const figure = {
  shoulderHalfWidth: 44,
  upperArm: 64,
  forearm: 70,
  hand: 14,
  /** Soft, fixed elbow bend in the horizontal plane. */
  elbowBendDeg: 40,
  /** Arm sits a little below shoulder height. */
  armDropDeg: 4,
  /** Open position: elbows in line with the shoulders. */
  openSweepDeg: 0,
  /** Where the hands meet in front of the chest. */
  meetX: 6,
  head: { x: 0, y: -54, z: 2 },
  neck: { x: 0, y: -16, z: 0 },
  hips: { x: 0, y: 118, z: 0 },
} as const;

interface Modifiers {
  shoulder: Point3;
  head: Point3;
  armDropDeg: number;
  elbowBendDeg: number;
  wristBendDeg: number;
  openSweepDeg: number;
  /** Extra sweep past where the hands meet (overreaching). */
  overreachDeg: number;
}

const neutral = (): Modifiers => ({
  shoulder: { x: 0, y: 0, z: 0 },
  head: { x: 0, y: 0, z: 0 },
  armDropDeg: figure.armDropDeg,
  elbowBendDeg: figure.elbowBendDeg,
  wristBendDeg: 0,
  openSweepDeg: figure.openSweepDeg,
  overreachDeg: 0,
});

const add = (a: Point3, b: Point3): Point3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** How each pec-fly control bends the pose (only the pec_fly controls apply here). */
const controlEffects: Partial<Record<MovementControlId, (m: Modifiers) => void>> = {
  elbows_drop: (m) => { m.armDropDeg = 38; },
  elbows_behind_body: (m) => { m.openSweepDeg = -42; },
  shoulders_roll_forward: (m) => {
    m.shoulder = add(m.shoulder, { x: -6, y: 5, z: 18 });
    m.head = add(m.head, { x: 0, y: 4, z: 10 });
    m.overreachDeg += 8;
  },
  shoulder_blades_lift: (m) => {
    m.shoulder = add(m.shoulder, { x: -2, y: -13, z: 0 });
  },
  wrists_bend: (m) => { m.wristBendDeg = -55; },
  torso_lean_back: (m) => {
    m.shoulder = add(m.shoulder, { x: 0, y: 8, z: -18 });
    m.head = add(m.head, { x: 0, y: 12, z: -24 });
  },
  pull_with_hands: (m) => { m.elbowBendDeg = 80; },
};

/** The phase at which each control's fault is easiest to see, for paused views. */
export const showcasePhase: Partial<Record<MovementControlId, number>> = {
  elbows_drop: 0.5,
  elbows_behind_body: 0,
  shoulders_roll_forward: 1,
  shoulder_blades_lift: 1,
  wrists_bend: 0.5,
  torso_lean_back: 1,
  pull_with_hands: 1,
};

function direction(sweepDeg: number, dropDeg: number, side: 1 | -1): Point3 {
  const sweep = sweepDeg * DEG;
  const drop = dropDeg * DEG;
  return { x: side * Math.cos(sweep) * Math.cos(drop), y: Math.sin(drop), z: Math.sin(sweep) * Math.cos(drop) };
}

const along = (from: Point3, dir: Point3, length: number): Point3 => ({
  x: from.x + dir.x * length, y: from.y + dir.y * length, z: from.z + dir.z * length,
});

function arm(shoulder: Point3, sweepDeg: number, m: Modifiers, side: 1 | -1): ArmPose {
  const elbow = along(shoulder, direction(sweepDeg, m.armDropDeg, side), figure.upperArm);
  const wrist = along(elbow, direction(sweepDeg + m.elbowBendDeg, m.armDropDeg, side), figure.forearm);
  const hand = along(wrist, direction(sweepDeg + m.elbowBendDeg + m.wristBendDeg, m.armDropDeg, side), figure.hand);
  return { shoulder, elbow, wrist, hand };
}

/** Sweep angle at which the right hand's grip reaches the midline (bisection; x falls as sweep grows). */
function meetingSweep(shoulder: Point3, m: Modifiers): number {
  const gripX = (sweep: number) => {
    const { wrist, hand } = arm(shoulder, sweep, m, 1);
    return (wrist.x + hand.x) / 2;
  };
  let lo = 0;
  let hi = 175 - m.elbowBendDeg;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (gripX(mid) > figure.meetX) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** The figure at `phase` (0 open → 1 together) with the given faulty movement controls active. */
export function pecFlyPose(phase: number, controls: Iterable<MovementControlId> = []): PecFlyPose {
  const p = clamp01(phase);
  const m = neutral();
  for (const control of new Set(controls)) controlEffects[control]?.(m);

  const rightShoulder = add({ x: figure.shoulderHalfWidth, y: 0, z: 0 }, m.shoulder);
  const leftShoulder = { ...rightShoulder, x: -rightShoulder.x };
  const together = meetingSweep(rightShoulder, m) + m.overreachDeg;
  const sweepDeg = m.openSweepDeg + (together - m.openSweepDeg) * p;

  return {
    phase: p,
    head: add(figure.head, m.head),
    neck: add(figure.neck, { x: 0, y: m.shoulder.y, z: m.shoulder.z }),
    hips: figure.hips,
    left: arm(leftShoulder, sweepDeg, m, -1),
    right: arm(rightShoulder, sweepDeg, m, 1),
    sweepDeg,
  };
}

// ── Projection and timing ────────────────────────────────────────────────────

export const view = { width: 360, height: 360, originX: 180, originY: 112, depthDrop: 0.22 } as const;

/** Raised front camera: points nearer the viewer sit lower on screen and slightly larger. */
export function project(point: Point3): Point2 {
  const scale = 1 + point.z / 600;
  return { x: view.originX + point.x * scale, y: view.originY + point.y * scale + point.z * view.depthDrop };
}

/** Eased phase for a position `u` (0–1) in one rep cycle: open → together → open. */
export function phaseAtCycle(u: number): number {
  const wrapped = ((u % 1) + 1) % 1;
  return (1 - Math.cos(2 * Math.PI * wrapped)) / 2;
}

/** The first cycle position (closing half) that reaches `phase`. */
export function cycleForPhase(phase: number): number {
  return Math.acos(1 - 2 * clamp01(phase)) / (2 * Math.PI);
}
