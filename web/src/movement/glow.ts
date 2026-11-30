import type { ExercisePack, Fault, MovementControlId, RegionId } from '../../../src/brain/index.ts';
import { project, type PecFlyPose, type Point3 } from './pose.ts';

// Pure pressure-glow model (SPT-46): which regions glow for a pack and its active
// movement controls, and where those regions sit on the posed figure.

export type MovementFault = Fault & { readonly visual: NonNullable<Fault['visual']> };

/** Faults the movement view can show, in pack order. Voice-only faults are skipped. */
export function movementFaults(pack: ExercisePack): readonly MovementFault[] {
  return pack.faults.filter((fault): fault is MovementFault => fault.visual !== undefined);
}

/** Movement controls for the given active fault ids, in pack order. Unknown ids are ignored. */
export function controlsForFaults(pack: ExercisePack, faultIds: Iterable<string>): MovementControlId[] {
  const active = new Set(faultIds);
  return [...new Set(movementFaults(pack).filter((fault) => active.has(fault.id)).map((fault) => fault.visual.control))];
}

export interface Glow {
  /** `target`: where the pack says you should feel it. `fault`: where a fault moves the pressure. */
  readonly kind: 'target' | 'fault';
  readonly regions: readonly RegionId[];
  /** Faults responsible for a `fault` glow, in pack order. */
  readonly faultIds: readonly string[];
}

/** The glow for a pack with these movement controls active. No active fault → the target regions. */
export function glowFor(pack: ExercisePack, controls: Iterable<MovementControlId>): Glow {
  const active = new Set(controls);
  const faults = movementFaults(pack).filter((fault) => active.has(fault.visual.control));
  if (faults.length === 0) return { kind: 'target', regions: pack.targetRegions, faultIds: [] };
  const regions = [...new Set(faults.flatMap((fault) => fault.visual.pressureMovesTo))];
  return { kind: 'fault', regions, faultIds: faults.map((fault) => fault.id) };
}

export interface GlowSpot {
  readonly region: RegionId;
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  /** The region is on the back of the body, so the spot is drawn as seen through the figure. */
  readonly behind: boolean;
}

interface Anchor { readonly at: Point3; readonly rx: number; readonly ry: number; readonly behind?: boolean }

const mid = (a: Point3, b: Point3): Point3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const shift = (a: Point3, x: number, y: number, z: number): Point3 => ({ x: a.x + x, y: a.y + y, z: a.z + z });
const bothSides = (make: (side: 1 | -1) => Anchor): Anchor[] => [make(-1), make(1)];

/** Where each region sits on the posed figure. Exhaustive so a new region id fails typecheck. */
const anchors: Record<RegionId, (pose: PecFlyPose) => readonly Anchor[]> = {
  'chest.upper': (pose) => [{ at: shift(mid(pose.left.shoulder, pose.right.shoulder), 0, 12, 6), rx: 36, ry: 12 }],
  'chest.middle': (pose) => [{ at: shift(mid(pose.left.shoulder, pose.right.shoulder), 0, 28, 6), rx: 34, ry: 20 }],
  'chest.lower': (pose) => [{ at: shift(mid(pose.left.shoulder, pose.right.shoulder), 0, 46, 6), rx: 32, ry: 11 }],
  'shoulders.front': (pose) => [pose.left, pose.right].map((arm) => ({ at: shift(arm.shoulder, 0, 4, 10), rx: 15, ry: 15 })),
  'shoulders.side': (pose) => [pose.left, pose.right].map((arm) => ({ at: shift(arm.shoulder, Math.sign(arm.shoulder.x) * 10, 4, 0), rx: 12, ry: 15 })),
  'shoulders.rear': (pose) => [pose.left, pose.right].map((arm) => ({ at: shift(arm.shoulder, 0, 2, -12), rx: 15, ry: 14, behind: true })),
  biceps: (pose) => [pose.left, pose.right].map((arm) => ({ at: mid(arm.shoulder, arm.elbow), rx: 17, ry: 12 })),
  triceps: (pose) => [pose.left, pose.right].map((arm) => ({ at: mid(arm.shoulder, arm.elbow), rx: 17, ry: 12, behind: true })),
  forearms: (pose) => [pose.left, pose.right].map((arm) => ({ at: mid(arm.elbow, arm.wrist), rx: 17, ry: 11 })),
  lats: () => bothSides((side) => ({ at: { x: side * 34, y: 52, z: -8 }, rx: 12, ry: 26, behind: true })),
  upper_back: (pose) => [{ at: shift(mid(pose.left.shoulder, pose.right.shoulder), 0, 4, -14), rx: 34, ry: 16, behind: true }],
  lower_back: () => [{ at: { x: 0, y: 100, z: -10 }, rx: 26, ry: 12, behind: true }],
  abs: () => [{ at: { x: 0, y: 82, z: 6 }, rx: 22, ry: 24 }],
  quads: () => bothSides((side) => ({ at: { x: side * 22, y: 122, z: 30 }, rx: 14, ry: 14 })),
  hamstrings: () => bothSides((side) => ({ at: { x: side * 22, y: 126, z: 30 }, rx: 14, ry: 12, behind: true })),
  glutes: () => bothSides((side) => ({ at: { x: side * 18, y: 122, z: -8 }, rx: 14, ry: 10, behind: true })),
  calves: () => bothSides((side) => ({ at: { x: side * 30, y: 158, z: 58 }, rx: 9, ry: 16, behind: true })),
};

/** Screen-space glow spots for these regions on this pose. */
export function glowSpots(regions: readonly RegionId[], pose: PecFlyPose): GlowSpot[] {
  return regions.flatMap((region) => anchors[region](pose).map(({ at, rx, ry, behind = false }) => {
    const { x, y } = project(at);
    return { region, cx: x, cy: y, rx, ry, behind };
  }));
}
