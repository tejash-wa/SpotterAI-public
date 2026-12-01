import type { MovementControlId, RegionId } from '../../../../src/brain/index.ts';
import type { GlowSpot } from '../glow.ts';

// Shared, data-driven figure rig for the upper-body movement views (SPT-51).
//
// One skeleton (joints + parent links) is posed from two keyframes per exercise (start and
// end of the rep) and bent by per-exercise control effects. World space: x is the figure's
// right (+) / left (−), y points down, z points forward for upright exercises. Only the
// right side is authored; the left side mirrors it. Numbers are illustrative proportions,
// not a measurement of the user.

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }
export interface Point2 { readonly x: number; readonly y: number }

export const midJoints = ['pelvis', 'spine', 'neck', 'head'] as const;
export const sideJoints = ['shoulder', 'elbow', 'wrist', 'grip', 'hip', 'knee', 'ankle', 'toe'] as const;
export type MidJoint = (typeof midJoints)[number];
export type SideJoint = (typeof sideJoints)[number];
export type Joint = MidJoint | SideJoint;
export type Side = 'left' | 'right';

/** One authored keyframe: midline joints plus the figure's right-side joints. */
export type Keyframe = Readonly<Record<Joint, Point3>>;

export interface RigPose {
  /** Rep position, 0 = start of the rep, 1 = end of the working (concentric) part. */
  readonly phase: number;
  readonly mid: Readonly<Record<MidJoint, Point3>>;
  readonly right: Readonly<Record<SideJoint, Point3>>;
  readonly left: Readonly<Record<SideJoint, Point3>>;
}

/** Parent of each joint; children follow their parent when a control moves it. */
export const parentOf: Readonly<Record<Joint, Joint | null>> = {
  pelvis: null, spine: 'pelvis', neck: 'spine', head: 'neck',
  shoulder: 'neck', elbow: 'shoulder', wrist: 'elbow', grip: 'wrist',
  hip: 'pelvis', knee: 'hip', ankle: 'knee', toe: 'ankle',
};

/** Joints in parent-before-child order. */
const jointOrder: readonly Joint[] = ['pelvis', 'spine', 'neck', 'head', 'shoulder', 'elbow', 'wrist', 'grip', 'hip', 'knee', 'ankle', 'toe'];

/** How strongly a control shows across the rep: always, growing with the rep, fading, or peaking mid-rep. */
export type Weight = 'always' | 'phase' | 'early' | 'mid';

export interface Rotation {
  /** Joint the subtree turns around. */
  readonly pivot: Joint;
  /** Root of the subtree that turns (it and every descendant). */
  readonly subtree: Joint;
  readonly axis: 'x' | 'y' | 'z';
  /** Degrees; for the y and z axes the left side mirrors the angle. */
  readonly deg: number;
}

/** How one movement control bends the pose for one exercise. All parts are optional. */
export interface ControlEffect {
  readonly weight?: Weight;
  readonly rotate?: readonly Rotation[];
  /** Moves a joint and everything below it (offsets are for the right side; left mirrors x). */
  readonly move?: Partial<Record<Joint, Point3>>;
  /** Moves only this joint, bending the segments either side of it. */
  readonly nudge?: Partial<Record<Joint, Point3>>;
  /** Fraction of the rep the figure reaches (a partial range of motion). */
  readonly range?: number;
  /** Rep position where the fault is easiest to see when paused. */
  readonly showAt: number;
}

export interface Camera {
  /** 0 = front view, 90 = the figure's left side faces the viewer. */
  readonly yawDeg: number;
  /** How far nearer points sit lower on screen (a slightly raised camera). */
  readonly drop: number;
}

export type MachinePart =
  | { readonly kind: 'steel' | 'cable' | 'bar' | 'pad' | 'seat' | 'handle'; readonly from: Point3; readonly to: Point3; readonly layer: Layer }
  | { readonly kind: 'pulley' | 'plate'; readonly at: Point3; readonly r: number; readonly layer: Layer };
/** `back` behind the figure, `front` in front of the torso, `hand-*` drawn with that hand. */
export type Layer = 'back' | 'front' | 'hand-left' | 'hand-right';

// ── Vector helpers ───────────────────────────────────────────────────────────

const DEG = Math.PI / 180;
export const v3 = (x: number, y: number, z: number): Point3 => ({ x, y, z });
export const add = (a: Point3, b: Point3): Point3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: Point3, k: number): Point3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Point3) => Math.hypot(a.x, a.y, a.z);
export const distance = (a: Point3, b: Point3) => length(sub(a, b));
export const mid3 = (a: Point3, b: Point3): Point3 => scale(add(a, b), 0.5);
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const normalize = (a: Point3): Point3 => { const n = length(a); return n > 1e-9 ? scale(a, 1 / n) : v3(0, 0, 0); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mirror = (a: Point3): Point3 => ({ x: -a.x, y: a.y, z: a.z });

function rotateAbout(point: Point3, pivot: Point3, axis: Rotation['axis'], deg: number): Point3 {
  const a = deg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const { x, y, z } = sub(point, pivot);
  const turned = axis === 'x' ? v3(x, y * c - z * s, y * s + z * c)
    : axis === 'y' ? v3(x * c + z * s, y, -x * s + z * c)
      : v3(x * c - y * s, x * s + y * c, z);
  return add(pivot, turned);
}

// ── Posing ───────────────────────────────────────────────────────────────────

export interface RigSpec {
  readonly start: Keyframe;
  readonly end: Keyframe;
  readonly effects: Partial<Record<MovementControlId, ControlEffect>>;
}

/** Internal flat pose: mid joints by name, side joints as `name.right` / `name.left`. */
type Flat = Record<string, Point3>;
const key = (joint: Joint, side: Side) => ((midJoints as readonly string[]).includes(joint) ? joint : `${joint}.${side}`);
const isMid = (joint: Joint): joint is MidJoint => (midJoints as readonly string[]).includes(joint);
const sideOf = (side: Side, point: Point3) => (side === 'right' ? point : mirror(point));

function isDescendant(joint: Joint, root: Joint): boolean {
  for (let at: Joint | null = joint; at; at = parentOf[at]) if (at === root) return true;
  return false;
}

/** Interpolates the keyframes, keeping every bone's length (so rotating limbs arc instead of shrinking). */
function interpolate(start: Keyframe, end: Keyframe, t: number): Flat {
  const flat: Flat = {};
  for (const side of ['right', 'left'] as const) {
    for (const joint of jointOrder) {
      const k = key(joint, side);
      if (flat[k]) continue;
      const a = sideOf(side, start[joint]);
      const b = sideOf(side, end[joint]);
      const parent = parentOf[joint];
      if (!parent) { flat[k] = v3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t)); continue; }
      const pa = sideOf(side, start[parent]);
      const pb = sideOf(side, end[parent]);
      const boneA = sub(a, pa);
      const boneB = sub(b, pb);
      const dir = normalize(add(scale(boneA, 1 - t), scale(boneB, t)));
      const bone = lerp(length(boneA), length(boneB), t);
      flat[k] = add(flat[key(parent, side)]!, scale(dir, bone));
    }
  }
  return flat;
}

const weightAt = (weight: Weight, phase: number) =>
  weight === 'always' ? 1 : weight === 'phase' ? phase : weight === 'early' ? 1 - phase : Math.sin(Math.PI * phase);

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** The figure at `phase` (0 start → 1 end of the rep) with the given faulty controls active. */
export function rigPose(spec: RigSpec, phase: number, controls: Iterable<MovementControlId> = []): RigPose {
  const p = clamp01(phase);
  const active = (Object.keys(spec.effects) as MovementControlId[]).filter((id) => new Set(controls).has(id));
  const effects = active.map((id) => spec.effects[id]!);
  const reach = Math.min(1, ...effects.map((effect) => effect.range ?? 1));
  const flat = interpolate(spec.start, spec.end, p * reach);

  for (const effect of effects) {
    const w = weightAt(effect.weight ?? 'always', p);
    for (const turn of effect.rotate ?? []) {
      for (const side of ['right', 'left'] as const) {
        const mirrored = side === 'left' && turn.axis !== 'x' ? -1 : 1;
        for (const joint of jointOrder) {
          if (!isDescendant(joint, turn.subtree)) continue;
          if (isMid(joint) && side === 'left') continue;
          const k = key(joint, side);
          flat[k] = rotateAbout(flat[k]!, flat[key(turn.pivot, side)]!, turn.axis, turn.deg * w * mirrored);
        }
      }
    }
    for (const [root, offset] of Object.entries(effect.move ?? {}) as [Joint, Point3][]) {
      for (const side of ['right', 'left'] as const) {
        for (const joint of jointOrder) {
          if (!isDescendant(joint, root) || (isMid(joint) && side === 'left')) continue;
          // A midline root moves both sides once; a side root moves its own side.
          const k = key(joint, side);
          flat[k] = add(flat[k]!, scale(sideOf(side, offset), w));
        }
      }
    }
    for (const [joint, offset] of Object.entries(effect.nudge ?? {}) as [Joint, Point3][]) {
      for (const side of isMid(joint) ? (['right'] as const) : (['right', 'left'] as const)) {
        const k = key(joint, side);
        flat[k] = add(flat[k]!, scale(sideOf(side, offset), w));
      }
    }
  }

  const pick = (side: Side) => Object.fromEntries(sideJoints.map((joint) => [joint, flat[`${joint}.${side}`]!])) as Record<SideJoint, Point3>;
  return {
    phase: p,
    mid: Object.fromEntries(midJoints.map((joint) => [joint, flat[joint]!])) as Record<MidJoint, Point3>,
    right: pick('right'),
    left: pick('left'),
  };
}

// ── Camera ───────────────────────────────────────────────────────────────────

/** Direction from the figure toward the viewer. */
export const toViewer = (camera: Camera): Point3 => v3(-Math.sin(camera.yawDeg * DEG), 0, Math.cos(camera.yawDeg * DEG));

/** How near a point is to the viewer (larger = nearer). */
export const depthOf = (camera: Camera, point: Point3) => dot(point, toViewer(camera));

/** Turntable camera, slightly raised: nearer points sit lower on screen and slightly larger. */
export function project(camera: Camera, point: Point3): Point2 {
  const a = camera.yawDeg * DEG;
  const across = point.x * Math.cos(a) + point.z * Math.sin(a);
  const depth = depthOf(camera, point);
  const k = 1 + depth / 600;
  return { x: across * k, y: point.y * k + depth * camera.drop };
}

/** Screen direction that a world direction runs along (unnormalised). */
const screenAxisX = (camera: Camera): Point3 => v3(Math.cos(camera.yawDeg * DEG), 0, Math.sin(camera.yawDeg * DEG));

// ── Body frame and torso outline ────────────────────────────────────────────

export interface BodyFrame {
  /** Pelvis → neck. */
  readonly up: Point3;
  /** Left shoulder → right shoulder. */
  readonly across: Point3;
  /** Out of the chest. */
  readonly forward: Point3;
}

export function bodyFrame(pose: RigPose): BodyFrame {
  const up = normalize(sub(pose.mid.neck, pose.mid.pelvis));
  const rough = normalize(sub(pose.right.hip, pose.left.hip));
  const forward = normalize(cross(up, rough));
  return { up, across: normalize(cross(forward, up)), forward };
}

/** Half-width (across) and half-depth (front to back) of the torso at pelvis, spine and neck. */
export const torsoSize = { pelvis: [30, 20], spine: [30, 17], neck: [38, 18] } as const;

/**
 * Screen outline of the torso as a closed polygon: a ribbon along pelvis → spine → neck whose
 * width at each level is the projected width of an elliptical cross-section, so it reads from
 * the front, the side or anything between, and bends when the spine is pushed.
 */
export function torsoOutline(camera: Camera, pose: RigPose): Point2[] {
  const frame = bodyFrame(pose);
  const levels = (['pelvis', 'spine', 'neck'] as const).map((joint) => ({ joint, at: pose.mid[joint] }));
  const screen = levels.map(({ at }) => project(camera, at));
  const ex = screenAxisX(camera);
  const left: Point2[] = [];
  const right: Point2[] = [];
  levels.forEach(({ joint }, index) => {
    const prev = screen[Math.max(0, index - 1)]!;
    const next = screen[Math.min(screen.length - 1, index + 1)]!;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tn = Math.hypot(tx, ty) || 1;
    const nx = -ty / tn;
    const ny = tx / tn;
    // The world direction under the screen normal, to size the cross-section.
    const world = normalize(add(scale(ex, nx), v3(0, ny, 0)));
    const [halfW, halfD] = torsoSize[joint];
    const half = Math.hypot(halfW * dot(world, frame.across), halfD * dot(world, frame.forward), 10 * dot(world, frame.up));
    const c = screen[index]!;
    left.push({ x: c.x + nx * half, y: c.y + ny * half });
    right.push({ x: c.x - nx * half, y: c.y - ny * half });
  });
  return [...left, ...right.reverse()];
}

// ── Pressure glow anchors ────────────────────────────────────────────────────

interface Anchor { readonly at: Point3; readonly normal: Point3; readonly rx: number; readonly ry: number }

/** Direction across a limb segment that is nearest to `toward`. */
function across(segment: Point3, toward: Point3, fallback: Point3): Point3 {
  const t = normalize(segment);
  const n = sub(toward, scale(t, dot(toward, t)));
  if (length(n) > 0.3) return normalize(n);
  return normalize(sub(fallback, scale(t, dot(fallback, t))));
}

const bothSides = (pose: RigPose, make: (joints: Record<SideJoint, Point3>, sign: 1 | -1) => Anchor): Anchor[] =>
  [make(pose.left, -1), make(pose.right, 1)];

/** Where each region sits on the posed figure. Exhaustive so a new region id fails typecheck. */
const anchors: Record<RegionId, (pose: RigPose, f: BodyFrame) => readonly Anchor[]> = {
  'chest.upper': (pose, f) => [{ at: add(pose.mid.neck, add(scale(f.up, -16), scale(f.forward, 16))), normal: f.forward, rx: 32, ry: 11 }],
  'chest.middle': (pose, f) => [{ at: add(pose.mid.neck, add(scale(f.up, -32), scale(f.forward, 16))), normal: f.forward, rx: 30, ry: 18 }],
  'chest.lower': (pose, f) => [{ at: add(pose.mid.neck, add(scale(f.up, -50), scale(f.forward, 16))), normal: f.forward, rx: 28, ry: 10 }],
  'shoulders.front': (pose, f) => bothSides(pose, (j) => ({ at: add(j.shoulder, scale(f.forward, 9)), normal: f.forward, rx: 13, ry: 13 })),
  'shoulders.side': (pose, f) => bothSides(pose, (j, s) => ({ at: add(j.shoulder, scale(f.across, s * 10)), normal: scale(f.across, s), rx: 11, ry: 14 })),
  'shoulders.rear': (pose, f) => bothSides(pose, (j) => ({ at: add(j.shoulder, scale(f.forward, -9)), normal: scale(f.forward, -1), rx: 13, ry: 13 })),
  biceps: (pose, f) => bothSides(pose, (j) => {
    const n = across(sub(j.elbow, j.shoulder), sub(j.wrist, j.elbow), f.forward);
    return { at: add(mid3(j.shoulder, j.elbow), scale(n, 6)), normal: n, rx: 15, ry: 11 };
  }),
  triceps: (pose, f) => bothSides(pose, (j) => {
    const n = scale(across(sub(j.elbow, j.shoulder), sub(j.wrist, j.elbow), f.forward), -1);
    return { at: add(mid3(j.shoulder, j.elbow), scale(n, 6)), normal: n, rx: 15, ry: 11 };
  }),
  forearms: (pose, f) => bothSides(pose, (j) => ({ at: mid3(j.elbow, j.wrist), normal: across(sub(j.wrist, j.elbow), f.forward, f.up), rx: 14, ry: 10 })),
  lats: (pose, f) => bothSides(pose, (_j, s) => ({
    at: add(mid3(pose.mid.spine, pose.mid.neck), add(scale(f.across, s * 28), scale(f.forward, -6))),
    normal: normalize(add(scale(f.across, s * 0.7), scale(f.forward, -0.7))), rx: 12, ry: 26,
  })),
  upper_back: (pose, f) => [{ at: add(pose.mid.neck, add(scale(f.up, -20), scale(f.forward, -16))), normal: scale(f.forward, -1), rx: 30, ry: 15 }],
  lower_back: (pose, f) => [{ at: add(pose.mid.spine, add(scale(f.up, -14), scale(f.forward, -16))), normal: scale(f.forward, -1), rx: 22, ry: 12 }],
  abs: (pose, f) => [{ at: add(pose.mid.spine, scale(f.forward, 16)), normal: f.forward, rx: 20, ry: 22 }],
  quads: (pose, f) => bothSides(pose, (j) => {
    const n = across(sub(j.knee, j.hip), f.forward, f.up);
    return { at: add(mid3(j.hip, j.knee), scale(n, 8)), normal: n, rx: 14, ry: 14 };
  }),
  hamstrings: (pose, f) => bothSides(pose, (j) => {
    const n = scale(across(sub(j.knee, j.hip), f.forward, f.up), -1);
    return { at: add(mid3(j.hip, j.knee), scale(n, 8)), normal: n, rx: 14, ry: 12 };
  }),
  glutes: (pose, f) => bothSides(pose, (j) => ({ at: add(j.hip, scale(f.forward, -14)), normal: scale(f.forward, -1), rx: 14, ry: 11 })),
  calves: (pose, f) => bothSides(pose, (j) => {
    const n = scale(across(sub(j.ankle, j.knee), f.forward, f.up), -1);
    return { at: add(mid3(j.knee, j.ankle), scale(n, 6)), normal: n, rx: 9, ry: 15 };
  }),
};

/** Screen-space glow spots; a spot facing away from the camera is marked `behind`. */
export function rigGlowSpots(camera: Camera, regions: readonly RegionId[], pose: RigPose): GlowSpot[] {
  const frame = bodyFrame(pose);
  const viewer = toViewer(camera);
  return regions.flatMap((region) => anchors[region](pose, frame).map(({ at, normal, rx, ry }) => {
    const { x, y } = project(camera, at);
    return { region, cx: x, cy: y, rx, ry, behind: dot(normal, viewer) < -0.2 };
  }));
}

// ── Framing ──────────────────────────────────────────────────────────────────

export interface ViewBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** Machine part points, for framing. */
export const partPoints = (part: MachinePart): Point3[] => ('at' in part ? [part.at] : [part.from, part.to]);

/** A view box that holds every pose and machine part given, padded, no taller than wide. */
export function frame(camera: Camera, poses: readonly RigPose[], parts: readonly MachinePart[], pad = 30): ViewBox {
  const points = [
    ...poses.flatMap((pose) => [...Object.values(pose.mid), ...Object.values(pose.right), ...Object.values(pose.left)]),
    ...parts.flatMap(partPoints),
  ].map((point) => project(camera, point));
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  let x = Math.min(...xs) - pad;
  let y = Math.min(...ys) - pad;
  let width = Math.max(...xs) + pad - x;
  let height = Math.max(...ys) + pad - y;
  if (width < height) { x -= (height - width) / 2; width = height; }
  if (height < width * 0.72) { y -= (width * 0.72 - height) / 2; height = width * 0.72; }
  return { x, y, width, height };
}
