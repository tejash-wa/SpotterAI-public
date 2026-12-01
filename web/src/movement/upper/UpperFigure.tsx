import { useId, type ReactNode } from 'react';

import type { Glow, GlowSpot } from '../glow.ts';
import type { DrawnExercise } from './exercises.ts';
import {
  add, bodyFrame, depthOf, project, scale, torsoOutline,
  type Camera, type Layer, type MachinePart, type Point3, type RigPose, type Side, type SideJoint, type ViewBox,
} from './rig.ts';

// Renders any upper-body exercise from the shared rig (SPT-51). Original, illustrative
// figure in the same palette as the pec-fly view; not a measurement of the user.

interface Props {
  readonly spec: DrawnExercise;
  readonly viewBox: ViewBox;
  readonly pose: RigPose;
  /** The correct pose at the same phase, outlined while a fault is active. */
  readonly ghost: RigPose | null;
  readonly glow: Glow;
  readonly spots: readonly GlowSpot[];
  readonly label: string;
}

const fmt = (value: number) => value.toFixed(1);

function drawer(camera: Camera) {
  const p = (point: Point3) => project(camera, point);
  const pts = (...points: Point3[]) => points.map((point) => { const { x, y } = p(point); return `${fmt(x)},${fmt(y)}`; }).join(' ');
  return { p, pts };
}

function Part({ part, camera }: { readonly part: MachinePart; readonly camera: Camera }) {
  if ('at' in part) {
    const at = project(camera, part.at);
    return <circle className={`up-${part.kind}`} cx={fmt(at.x)} cy={fmt(at.y)} r={part.r} />;
  }
  const a = project(camera, part.from);
  const b = project(camera, part.to);
  return <line className={`up-${part.kind}`} x1={fmt(a.x)} y1={fmt(a.y)} x2={fmt(b.x)} y2={fmt(b.y)} />;
}

const partsIn = (parts: readonly MachinePart[], layer: Layer, camera: Camera) =>
  parts.filter((part) => part.layer === layer).map((part, index) => <Part key={`${layer}-${index}`} part={part} camera={camera} />);

/** A limb is drawn behind the torso when it sits clearly farther from the camera than the body's midline. */
function isBehind(camera: Camera, joints: readonly Point3[], centre: Point3): boolean {
  const mean = joints.reduce((sum, joint) => sum + depthOf(camera, joint), 0) / joints.length;
  return mean < depthOf(camera, centre) - 14;
}

function Arm({ joints, camera, behind, hand }: { readonly joints: Record<SideJoint, Point3>; readonly camera: Camera; readonly behind: boolean; readonly hand: ReactNode }) {
  const { p, pts } = drawer(camera);
  const grip = p(joints.grip);
  return (
    <g className={behind ? 'mv-arm mv-arm-behind' : 'mv-arm'}>
      <polyline className="mv-limb mv-upper" points={pts(joints.shoulder, joints.elbow)} />
      <polyline className="mv-limb mv-fore" points={pts(joints.elbow, joints.wrist, joints.grip)} />
      {hand}
      <circle className="mv-hand" cx={fmt(grip.x)} cy={fmt(grip.y)} r={8.5} />
    </g>
  );
}

function Leg({ joints, camera, behind }: { readonly joints: Record<SideJoint, Point3>; readonly camera: Camera; readonly behind: boolean }) {
  const { pts } = drawer(camera);
  return (
    <g className={behind ? 'up-leg-behind' : undefined}>
      <polyline className="mv-leg" points={pts(joints.hip, joints.knee)} />
      <polyline className="mv-limb mv-shin" points={pts(joints.knee, joints.ankle)} />
      <polyline className="up-shoe" points={pts(joints.ankle, joints.toe)} />
    </g>
  );
}

function Torso({ pose, camera }: { readonly pose: RigPose; readonly camera: Camera }) {
  const { p } = drawer(camera);
  const outline = torsoOutline(camera, pose).map(({ x, y }) => `${fmt(x)},${fmt(y)}`).join(' ');
  const head = p(pose.mid.head);
  const neck = p(pose.mid.neck);
  // Screen directions for "up the body" and "where the face points", to place hair and nose.
  const frame = bodyFrame(pose);
  const ahead = p(add(pose.mid.head, scale(frame.forward, 10)));
  const fx = (ahead.x - head.x) / 10;
  const fy = (ahead.y - head.y) / 10;
  const upAngle = (Math.atan2(head.x - neck.x, neck.y - head.y) * 180) / Math.PI;
  return (
    <g>
      <line className="mv-limb mv-neck" x1={fmt(neck.x)} y1={fmt(neck.y)} x2={fmt(head.x)} y2={fmt(head.y)} />
      <polygon className="mv-torso" points={outline} />
      {[pose.left.shoulder, pose.right.shoulder].map((shoulder, index) => {
        const s = p(shoulder);
        return <circle key={index} className="mv-delt" cx={fmt(s.x)} cy={fmt(s.y + 2)} r={12} />;
      })}
      <circle className="mv-head" cx={fmt(head.x)} cy={fmt(head.y)} r={21} />
      {Math.hypot(fx, fy) > 0.35 && <circle className="mv-head" cx={fmt(head.x + fx * 20)} cy={fmt(head.y + fy * 20 + 2)} r={4.5} />}
      <path
        className="mv-hair"
        transform={`translate(${fmt(head.x - fx * 4)} ${fmt(head.y - fy * 4)}) rotate(${fmt(upAngle)})`}
        d="M-21,-2 Q-18,-26 0,-22 Q18,-26 21,-2 Q0,-12 -21,-2Z"
      />
    </g>
  );
}

function Ghost({ pose, camera }: { readonly pose: RigPose; readonly camera: Camera }) {
  const { p, pts } = drawer(camera);
  return (
    <g className="mv-ghost" aria-hidden="true">
      <polyline points={pts(pose.mid.pelvis, pose.mid.spine, pose.mid.neck)} />
      {[pose.left, pose.right].map((joints, index) => {
        const grip = p(joints.grip);
        return (
          <g key={index}>
            <polyline points={pts(joints.shoulder, joints.elbow, joints.wrist, joints.grip)} />
            <circle cx={fmt(grip.x)} cy={fmt(grip.y)} r={8.5} />
          </g>
        );
      })}
    </g>
  );
}

export function UpperFigure({ spec, viewBox, pose, ghost, glow, spots, label }: Props) {
  const id = useId().replace(/:/g, '');
  const gradient = `${id}-${glow.kind}`;
  const { camera } = spec;
  const parts = spec.machine(pose);
  const floor = project(camera, { x: 0, y: spec.floor.y, z: spec.floor.z });

  const sides = (['left', 'right'] as const).map((side: Side) => {
    const joints = pose[side];
    return {
      side,
      joints,
      armBehind: isBehind(camera, [joints.shoulder, joints.elbow, joints.wrist], pose.mid.neck),
      legBehind: isBehind(camera, [joints.hip, joints.knee, joints.ankle], pose.mid.pelvis),
    };
  });
  const arm = (side: (typeof sides)[number]) => (
    <Arm key={`arm-${side.side}`} joints={side.joints} camera={camera} behind={side.armBehind} hand={partsIn(parts, `hand-${side.side}`, camera)} />
  );
  const leg = (side: (typeof sides)[number]) => <Leg key={`leg-${side.side}`} joints={side.joints} camera={camera} behind={side.legBehind} />;

  return (
    <svg className="mv-svg" viewBox={`${fmt(viewBox.x)} ${fmt(viewBox.y)} ${fmt(viewBox.width)} ${fmt(viewBox.height)}`} role="img" aria-label={label}>
      <defs>
        <radialGradient id={gradient}>
          <stop offset="0%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.95} />
          <stop offset="55%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.5} />
          <stop offset="100%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse className="mv-floor" cx={fmt(floor.x)} cy={fmt(floor.y)} rx={viewBox.width * 0.4} ry={16} />
      <g className="up-machine">{partsIn(parts, 'back', camera)}</g>
      {sides.filter((side) => side.legBehind).map(leg)}
      {sides.filter((side) => side.armBehind).map(arm)}
      <Torso pose={pose} camera={camera} />
      {sides.filter((side) => !side.legBehind).map(leg)}
      <g className="up-machine">{partsIn(parts, 'front', camera)}</g>
      {sides.filter((side) => !side.armBehind).map(arm)}
      {ghost && <Ghost pose={ghost} camera={camera} />}
      <g className="mv-glow" aria-hidden="true">
        {spots.map((spot, index) => (
          <g key={`${spot.region}-${index}`} className={spot.behind ? 'mv-spot mv-spot-behind' : 'mv-spot'}>
            <ellipse cx={fmt(spot.cx)} cy={fmt(spot.cy)} rx={spot.rx * 1.6} ry={spot.ry * 1.6} fill={`url(#${gradient})`} />
            {spot.behind && <ellipse className={`mv-behind-ring mv-ring-${glow.kind}`} cx={fmt(spot.cx)} cy={fmt(spot.cy)} rx={spot.rx} ry={spot.ry} />}
          </g>
        ))}
      </g>
    </svg>
  );
}
