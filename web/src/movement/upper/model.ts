import type { MovementControlId, RegionId } from '../../../../src/brain/index.ts';
import type { GlowSpot } from '../glow.ts';
import { upperExercises, type UpperSvgId } from './exercises.ts';
import { frame, rigGlowSpots, rigPose, type ControlEffect, type RigPose, type ViewBox } from './rig.ts';

// Pure entry points for the upper-body movement views (SPT-51): pose, glow spots, framing.

const effectOf = (id: UpperSvgId, control: MovementControlId): ControlEffect | undefined =>
  (upperExercises[id].effects as Partial<Record<MovementControlId, ControlEffect>>)[control];

/** Controls this view can draw, in contract order. */
export const upperControls = (id: UpperSvgId): MovementControlId[] => Object.keys(upperExercises[id].effects) as MovementControlId[];

/** The figure for exercise `id` at `phase` (0 rep start → 1 rep end) with these faulty controls active. */
export function upperPose(id: UpperSvgId, phase: number, controls: Iterable<MovementControlId> = []): RigPose {
  return rigPose(upperExercises[id], phase, controls);
}

/** Screen glow spots for these regions on this pose. */
export function upperGlowSpots(id: UpperSvgId, regions: readonly RegionId[], pose: RigPose): GlowSpot[] {
  return rigGlowSpots(upperExercises[id].camera, regions, pose);
}

/** Rep position where a control's fault is easiest to see. */
export const showcasePhaseFor = (id: UpperSvgId, control: MovementControlId | undefined): number =>
  (control ? effectOf(id, control)?.showAt : undefined) ?? 0.5;

const frames = new Map<UpperSvgId, ViewBox>();

/** A fixed view box that holds the whole rep with any combination of faults, so the camera never jumps. */
export function upperViewBox(id: UpperSvgId): ViewBox {
  const cached = frames.get(id);
  if (cached) return cached;
  const spec = upperExercises[id];
  const controls = upperControls(id);
  const combos = [[], controls, ...controls.map((control) => [control])];
  const poses = [0, 0.25, 0.5, 0.75, 1].flatMap((phase) => combos.map((combo) => rigPose(spec, phase, combo)));
  const box = frame(spec.camera, poses, poses.flatMap((pose) => spec.machine(pose)));
  frames.set(id, box);
  return box;
}
