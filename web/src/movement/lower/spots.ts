import type { RegionId } from '../../../../src/brain/index.ts';
import type { GlowSpot } from '../glow.ts';
import { anterior, backNormal, mid, spineMid, type LowerPose, type Point2 } from './rig.ts';

// Side-view glow anchors (SPT-52). Which regions glow comes from `../glow.ts` (`glowFor`);
// this only says where each region sits on the posed side-view figure.

interface Anchor { readonly at: Point2; readonly rx: number; readonly ry: number; readonly behind?: boolean }

const off = (a: Point2, dir: Point2, k: number): Point2 => ({ x: a.x + dir.x * k, y: a.y + dir.y * k });

/** A point on the curved spine, `t` from hip (0) to shoulder (1). */
function spineAt(pose: LowerPose, t: number): Point2 {
  const c = spineMid(pose);
  const u = 1 - t;
  return {
    x: u * u * pose.hip.x + 2 * u * t * (2 * c.x - (pose.hip.x + pose.shoulder.x) / 2) + t * t * pose.shoulder.x,
    y: u * u * pose.hip.y + 2 * u * t * (2 * c.y - (pose.hip.y + pose.shoulder.y) / 2) + t * t * pose.shoulder.y,
  };
}

/** Where each region sits on the side view. Exhaustive so a new region id fails typecheck. */
const anchors: Record<RegionId, (pose: LowerPose) => readonly Anchor[]> = {
  quads: (pose) => [{ at: off(mid(pose.hip, pose.knee, 0.55), anterior(pose.hip, pose.knee), 7), rx: 22, ry: 11 }],
  hamstrings: (pose) => [{ at: off(mid(pose.hip, pose.knee, 0.5), anterior(pose.hip, pose.knee), -8), rx: 22, ry: 10 }],
  glutes: (pose) => [{ at: off(off(pose.hip, backNormal(pose), 10), anterior(pose.hip, pose.knee), -4), rx: 15, ry: 15 }],
  calves: (pose) => [{ at: off(mid(pose.knee, pose.ankle, 0.4), anterior(pose.knee, pose.ankle), -6), rx: 10, ry: 16 }],
  lower_back: (pose) => [{ at: off(spineAt(pose, 0.25), backNormal(pose), 10), rx: 14, ry: 14 }],
  abs: (pose) => [{ at: off(spineAt(pose, 0.35), backNormal(pose), -12), rx: 13, ry: 17 }],
  lats: (pose) => [{ at: off(spineAt(pose, 0.62), backNormal(pose), 6), rx: 13, ry: 18 }],
  upper_back: (pose) => [{ at: off(spineAt(pose, 0.82), backNormal(pose), 10), rx: 16, ry: 13 }],
  'chest.upper': (pose) => [{ at: off(spineAt(pose, 0.88), backNormal(pose), -13), rx: 12, ry: 9 }],
  'chest.middle': (pose) => [{ at: off(spineAt(pose, 0.75), backNormal(pose), -14), rx: 12, ry: 12 }],
  'chest.lower': (pose) => [{ at: off(spineAt(pose, 0.62), backNormal(pose), -13), rx: 12, ry: 9 }],
  'shoulders.front': (pose) => [{ at: off(pose.shoulder, backNormal(pose), -6), rx: 11, ry: 11 }],
  'shoulders.side': (pose) => [{ at: pose.shoulder, rx: 12, ry: 12 }],
  'shoulders.rear': (pose) => [{ at: off(pose.shoulder, backNormal(pose), 7), rx: 11, ry: 11 }],
  biceps: (pose) => [{ at: mid(pose.shoulder, pose.elbow), rx: 12, ry: 9 }],
  triceps: (pose) => [{ at: mid(pose.shoulder, pose.elbow), rx: 12, ry: 9, behind: true }],
  forearms: (pose) => [{ at: mid(pose.elbow, pose.hand), rx: 11, ry: 8 }],
};

/** Screen-space glow spots for these regions on this side-view pose. */
export function lowerGlowSpots(regions: readonly RegionId[], pose: LowerPose): GlowSpot[] {
  return regions.flatMap((region) => anchors[region](pose).map(({ at, rx, ry, behind = false }) => ({ region, cx: at.x, cy: at.y, rx, ry, behind })));
}
