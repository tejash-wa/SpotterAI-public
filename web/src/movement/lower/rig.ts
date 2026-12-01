import type { MovementControlId } from '../../../../src/brain/index.ts';

// Pure side-view leg rig for the lower-body movement views (SPT-52).
//
// Every figure is drawn in SVG units in a 360 × 360 side view, y pointing down. All five
// figures share one chirality (the knee folds the same way relative to the thigh), so
// "front of the thigh" and "back of the torso" fall out of one formula for every
// exercise, whether the figure stands, sits, lies face down or bridges on its back.
// Numbers are illustrative proportions, not a measurement of the user.

export interface Point2 { readonly x: number; readonly y: number }

export type LowerSvgId = 'leg_press' | 'leg_extension' | 'leg_curl' | 'squat' | 'hip_thrust';

export interface LowerPose {
  /** 0 = start of the rep, 1 = the far end (see `lowerExercises[id].phaseNames`). */
  readonly phase: number;
  readonly hip: Point2;
  readonly knee: Point2;
  readonly ankle: Point2;
  readonly heel: Point2;
  readonly toe: Point2;
  readonly shoulder: Point2;
  readonly head: Point2;
  readonly elbow: Point2;
  readonly hand: Point2;
  /** Spine curve in SVG units: positive rounds the back outward, negative arches it. */
  readonly spineBend: number;
  /** Knees caving toward each other, 0–1, shown in the front-view inset. */
  readonly kneeIn: number;
  /** Where the load meets the body: footplate, pad, dumbbell or bar. */
  readonly load: Point2;
}

export const limbs = { thigh: 74, shin: 70, torso: 94, neck: 30, upperArm: 50, forearm: 46 } as const;
export const view = { width: 360, height: 360, floorY: 318 } as const;

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: Point2, b: Point2): Point2 => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (a: Point2, k: number): Point2 => ({ x: a.x * k, y: a.y * k });
const sub = (a: Point2, b: Point2): Point2 => ({ x: a.x - b.x, y: a.y - b.y });
export const mid = (a: Point2, b: Point2, t = 0.5): Point2 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const unit = (v: Point2): Point2 => { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; };
/** Unit vector at `deg` from straight up, positive toward +x. */
const fromUp = (deg: number): Point2 => ({ x: Math.sin(deg * DEG), y: -Math.cos(deg * DEG) });
/** Unit vector at `deg` from +x, positive turning downward (screen y). */
const polar = (deg: number): Point2 => ({ x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) });

/** The side a limb's front faces: the thigh's quads side, the shin's toe side. */
export const anterior = (from: Point2, to: Point2): Point2 => { const u = unit(sub(to, from)); return { x: u.y, y: -u.x }; };
/** The back of the torso, from the hip→shoulder line. */
export const backNormal = (pose: Pick<LowerPose, 'hip' | 'shoulder'>): Point2 => anterior(pose.hip, pose.shoulder);
/** The curved spine's middle point. */
export const spineMid = (pose: LowerPose): Point2 => add(mid(pose.hip, pose.shoulder), scale(backNormal(pose), pose.spineBend));

/**
 * Two-link solve from `root` toward `end`. Returns the middle joint and the reachable end.
 * `bend` −1 puts a knee in front of the hip→ankle line for this rig's chirality.
 * `hyper` pushes a straight joint past straight (a hard lockout).
 */
export function solve(root: Point2, end: Point2, l1: number, l2: number, bend: 1 | -1, hyper = 0): { mid: Point2; end: Point2 } {
  const d0 = Math.hypot(end.x - root.x, end.y - root.y) || 1e-6;
  const u = { x: (end.x - root.x) / d0, y: (end.y - root.y) / d0 };
  const d = Math.min(Math.max(d0, Math.abs(l1 - l2) + 1e-6), l1 + l2);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = { x: -u.y, y: u.x };
  const offset = h > 1e-3 ? bend * h : -bend * hyper;
  return { mid: add(add(root, scale(u, a)), scale(perp, offset)), end: add(root, scale(u, d)) };
}

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

type On = (control: MovementControlId) => boolean;
/** Fault strength that is visible at every phase and strongest at the far end of the rep. */
const grow = (p: number) => 0.35 + 0.65 * p;

interface Base {
  hip: Point2; ankle: Point2; leanFromUp?: number; torsoDir?: Point2; shoulder?: Point2;
  spineBend?: number; kneeIn?: number; hyper?: number;
}

/** Legs, torso and head from a hip, an ankle target and a torso direction. */
function body(p: number, base: Base) {
  const leg = solve(base.hip, base.ankle, limbs.thigh, limbs.shin, -1, base.hyper ?? 0);
  const shoulder = base.shoulder ?? add(base.hip, scale(base.torsoDir ?? fromUp(base.leanFromUp ?? 0), limbs.torso));
  const t = unit(sub(shoulder, base.hip));
  return { phase: p, hip: base.hip, knee: leg.mid, ankle: leg.end, shoulder, head: add(shoulder, scale(t, limbs.neck)), spineBend: base.spineBend ?? 0, kneeIn: base.kneeIn ?? 0 };
}

const flatFoot = (ankle: Point2, lift = 0) => ({
  heel: { x: ankle.x - 12 + 4 * lift, y: view.floorY - 2 - 15 * lift },
  toe: { x: ankle.x + 24, y: view.floorY - 2 },
});

/** Foot hanging off the shin, toes pointing to the shin's front. */
const shinFoot = (knee: Point2, ankle: Point2) => {
  const front = anterior(knee, ankle);
  const along = unit(sub(ankle, knee));
  return { heel: add(add(ankle, scale(front, -7)), scale(along, 6)), toe: add(add(ankle, scale(front, 20)), scale(along, 4)) };
};

const arm = (shoulder: Point2, hand: Point2, bend: 1 | -1) => {
  const { mid: elbow, end } = solve(shoulder, hand, limbs.upperArm, limbs.forearm, bend);
  return { elbow, hand: end };
};

// ── The five exercises ───────────────────────────────────────────────────────

/** Goblet squat on the floor. 0 = standing, 1 = bottom. */
function squat(p: number, on: On): LowerPose {
  const lift = on('heels_lift') ? grow(p) : 0;
  let hip = { x: lerp(186, 126, p), y: lerp(166, 244, p) };
  let lean = lerp(6, 34, p);
  let spineBend = 0;
  if (on('lean_forward')) { lean += 26 * grow(p); hip = add(hip, { x: -12 * p, y: -14 * p }); }
  if (on('heels_lift')) { hip = add(hip, { x: 14 * p, y: 2 * p }); lean -= 6 * p; }
  if (on('back_rounds')) { spineBend = 18 * grow(p); lean += 10 * p; }
  const ankle = { x: 196 + 6 * lift, y: 304 - 14 * lift };
  const b = body(p, { hip, ankle, leanFromUp: lean, spineBend, kneeIn: on('knees_cave') ? grow(p) : 0 });
  const back = backNormal(b);
  const t = unit(sub(b.shoulder, b.hip));
  // Dumbbell held at the chest, in front of the sternum.
  const load = add(add(b.hip, scale(t, limbs.torso * 0.72)), scale(back, -26));
  return { ...b, ...flatFoot(b.ankle, lift), ...arm(b.shoulder, add(load, scale(back, 6)), -1), load };
}

/** 45° leg press. Hips on the seat, feet on a sled. 0 = legs extended, 1 = deep. */
function legPress(p: number, on: On): LowerPose {
  const rail = polar(-38);
  let hip: Point2 = { x: 118, y: 238 };
  let reach = lerp(140, 76, p);
  let spineBend = 0;
  let hyper = 0;
  if (on('partial_range')) reach = lerp(140, 118, p);
  if (on('hips_lift_off')) { reach = lerp(140, 60, p); hip = add(hip, { x: 10 * p, y: -10 * p }); spineBend = 16 * grow(p); }
  if (on('lock_out_hard')) { reach = lerp(limbs.thigh + limbs.shin, 76, p); hyper = 6 * (1 - p) + 1; }
  const seatHip = { x: 118, y: 238 };
  const shoulder = add(seatHip, scale(fromUp(-50), limbs.torso));
  const ankle = add(seatHip, scale(rail, reach));
  const b = body(p, { hip, ankle, shoulder, spineBend, kneeIn: on('knees_cave') ? grow(p) : 0, hyper });
  const up = polar(-128);
  const load = add(b.ankle, scale(rail, 8));
  return {
    ...b,
    heel: add(add(b.ankle, scale(up, -8)), scale(rail, 6)),
    toe: add(add(b.ankle, scale(up, 22)), scale(rail, 5)),
    ...arm(b.shoulder, { x: seatHip.x + 18, y: seatHip.y + 10 }, -1),
    load,
  };
}

/** Seated leg extension. Knee at the machine's pivot. 0 = shins hanging, 1 = legs straight. */
function legExtension(p: number, on: On): LowerPose {
  const knee = { x: 204, y: 212 };
  let thighTilt = 0;
  let lean = -12;
  let flex = lerp(92, 4, p);
  if (on('partial_range')) flex = lerp(92, 45, p);
  if (on('lock_out_hard')) flex = lerp(92, -9, p);
  if (on('hips_lift_off')) { thighTilt = 12 * grow(p); lean -= 6 * p; }
  if (on('momentum_swing')) { lean -= 20 * grow(p); thighTilt += 4 * p; flex -= 6 * p; }
  const hip = add(knee, scale(polar(180 + thighTilt), limbs.thigh));
  const ankle = add(knee, scale(polar(flex), limbs.shin));
  const b = body(p, { hip, ankle, leanFromUp: lean });
  const feet = shinFoot(b.knee, b.ankle);
  return { ...b, ...feet, ...arm(b.shoulder, { x: 134, y: 232 }, -1), load: add(b.ankle, scale(anterior(b.knee, b.ankle), 12)) };
}

/** Lying leg curl, face down, head to the right. 0 = legs straight, 1 = heels to glutes. */
function legCurl(p: number, on: On): LowerPose {
  const knee = { x: 104, y: 212 };
  let hipLift = 0;
  let chestLift = 0;
  let flex = lerp(4, 118, p);
  if (on('partial_range')) flex = lerp(4, 58, p);
  if (on('hips_lift_off')) hipLift = 16 * grow(p);
  if (on('momentum_swing')) { chestLift = 18 * grow(p); hipLift += 5 * p; flex += 8 * p; }
  const hip = add(knee, scale(polar(-Math.asin(hipLift / limbs.thigh) / DEG), limbs.thigh));
  const shoulder = { x: hip.x + Math.sqrt(limbs.torso ** 2 - (hip.y - (204 - chestLift)) ** 2), y: 204 - chestLift };
  const ankle = add(knee, scale(polar(180 + flex), limbs.shin));
  const b = body(p, { hip, ankle, shoulder });
  return {
    ...b,
    head: add(b.head, { x: 0, y: -4 - chestLift * 0.4 }),
    ...shinFoot(b.knee, b.ankle),
    ...arm(b.shoulder, { x: 318, y: 238 }, -1),
    load: add(b.ankle, scale(anterior(b.knee, b.ankle), -11)),
  };
}

/** Barbell hip thrust, upper back on a bench. 0 = hips low, 1 = hips level with shoulders. */
function hipThrust(p: number, on: On): LowerPose {
  const shoulder = { x: 98, y: 216 };
  let angle = lerp(52, 0, p);
  let spineBend = 0;
  if (on('partial_range')) angle = lerp(52, 24, p);
  if (on('lower_back_arches')) { angle -= 14 * p; spineBend = -16 * grow(p); }
  const hip = add(shoulder, scale(polar(angle), limbs.torso));
  const b = body(p, { hip, ankle: { x: 252, y: 304 }, shoulder, spineBend, kneeIn: on('knees_cave') ? grow(p) : 0 });
  const front = scale(backNormal(b), -1);
  const load = add(b.hip, scale(front, 18));
  return { ...b, head: add(b.head, scale(front, 6)), ...flatFoot(b.ankle), ...arm(b.shoulder, load, -1), load };
}

export interface LowerExercise {
  readonly pose: (phase: number, on: On) => LowerPose;
  /** Scrubber words for phase near 0, in between, and near 1. */
  readonly phaseNames: readonly [string, string, string];
  /** Phase at which each control's fault is easiest to see, for paused views. */
  readonly showcase: Partial<Record<MovementControlId, number>>;
  /** Where the front-view knee inset sits, for exercises that can show caving knees. */
  readonly inset?: Point2;
}

export const lowerExercises: Record<LowerSvgId, LowerExercise> = {
  leg_press: {
    pose: legPress, phaseNames: ['Extended', 'Moving', 'Deep'], inset: { x: 14, y: 14 },
    showcase: { knees_cave: 1, hips_lift_off: 1, partial_range: 1, lock_out_hard: 0 },
  },
  leg_extension: {
    pose: legExtension, phaseNames: ['Bent', 'Moving', 'Straight'],
    showcase: { momentum_swing: 1, hips_lift_off: 1, partial_range: 1, lock_out_hard: 1 },
  },
  leg_curl: {
    pose: legCurl, phaseNames: ['Straight', 'Moving', 'Curled'],
    showcase: { hips_lift_off: 1, momentum_swing: 1, partial_range: 1 },
  },
  squat: {
    pose: squat, phaseNames: ['Standing', 'Moving', 'Bottom'], inset: { x: 266, y: 14 },
    showcase: { knees_cave: 1, heels_lift: 1, back_rounds: 1, lean_forward: 1 },
  },
  hip_thrust: {
    pose: hipThrust, phaseNames: ['Low', 'Moving', 'Top'], inset: { x: 266, y: 14 },
    showcase: { lower_back_arches: 1, knees_cave: 1, partial_range: 1 },
  },
};

export const lowerSvgIds = Object.keys(lowerExercises) as LowerSvgId[];

/** The figure for `id` at `phase` with the given faulty movement controls active. */
export function lowerPose(id: LowerSvgId, phase: number, controls: Iterable<MovementControlId> = []): LowerPose {
  const active = new Set(controls);
  return lowerExercises[id].pose(clamp01(phase), (control) => active.has(control));
}

export function phaseName(id: LowerSvgId, phase: number): string {
  const [low, between, high] = lowerExercises[id].phaseNames;
  return phase > 0.66 ? high : phase < 0.33 ? low : between;
}

// ── Front-view knee inset ────────────────────────────────────────────────────

export interface KneeInset {
  readonly hips: readonly [Point2, Point2];
  readonly knees: readonly [Point2, Point2];
  readonly feet: readonly [Point2, Point2];
}

/** Front view of both legs inside an 80 × 96 box: knees track the toes, or cave inward. */
export function kneeInset(kneeIn: number): KneeInset {
  const cave = 15 * clamp01(kneeIn);
  const side = (s: 1 | -1) => ({ hip: { x: 40 + s * 15, y: 22 }, knee: { x: 40 + s * (21 - cave), y: 52 }, foot: { x: 40 + s * 21, y: 84 } });
  const l = side(-1);
  const r = side(1);
  return { hips: [l.hip, r.hip], knees: [l.knee, r.knee], feet: [l.foot, r.foot] };
}
