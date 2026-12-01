import { useId } from 'react';

import type { Glow, GlowSpot } from '../glow.ts';
import { backNormal, kneeInset, lowerExercises, spineMid, view, type LowerPose, type LowerSvgId, type Point2 } from './rig.ts';

// Original, illustrative side views of the five lower-body exercises (SPT-52), drawn from
// the pure pose in rig.ts. Not a measurement of the user.

interface Props {
  readonly id: LowerSvgId;
  readonly pose: LowerPose;
  /** The correct pose at the same phase, outlined when a fault is active. */
  readonly ghost: LowerPose | null;
  readonly glow: Glow;
  readonly spots: readonly GlowSpot[];
  readonly label: string;
}

const f = (n: number) => n.toFixed(1);
const pts = (...points: Point2[]) => points.map((q) => `${f(q.x)},${f(q.y)}`).join(' ');
const add = (a: Point2, b: Point2, k = 1): Point2 => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const unit = (a: Point2, b: Point2): Point2 => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
const Line = ({ a, b, className }: { a: Point2; b: Point2; className?: string }) => <line className={className} x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} />;

/** Quadratic spine from hip to shoulder that passes through the bent mid point. */
function spinePath(pose: LowerPose): string {
  const c = spineMid(pose);
  const ctrl = { x: 2 * c.x - (pose.hip.x + pose.shoulder.x) / 2, y: 2 * c.y - (pose.hip.y + pose.shoulder.y) / 2 };
  return `M${f(pose.hip.x)},${f(pose.hip.y)} Q${f(ctrl.x)},${f(ctrl.y)} ${f(pose.shoulder.x)},${f(pose.shoulder.y)}`;
}

function Head({ pose }: { readonly pose: LowerPose }) {
  const back = backNormal(pose);
  const up = unit(pose.shoulder, pose.head);
  const hair = add(add(pose.head, back, 3), up, 3);
  const nose = add(pose.head, back, -16);
  return (
    <g>
      <circle className="mv-hair" cx={f(hair.x)} cy={f(hair.y)} r={17} />
      <circle className="mv-head" cx={f(pose.head.x - back.x)} cy={f(pose.head.y - back.y)} r={16} />
      <circle className="mv-head" cx={f(nose.x)} cy={f(nose.y)} r={3.5} />
    </g>
  );
}

function Body({ pose }: { readonly pose: LowerPose }) {
  const neckTop = add(pose.shoulder, unit(pose.shoulder, pose.head), 16);
  return (
    <g>
      <path className="mv-torso lv-torso" d={spinePath(pose)} />
      <Line className="mv-limb mv-neck" a={pose.shoulder} b={neckTop} />
      <Head pose={pose} />
      <polyline className="mv-leg lv-thigh" points={pts(add(pose.hip, unit(pose.knee, pose.hip), 4), pose.knee)} />
      <Line className="mv-limb mv-shin" a={pose.knee} b={pose.ankle} />
      <polygon className="mv-shoe" points={pts(pose.heel, add(pose.ankle, unit(pose.heel, pose.toe), -2), pose.toe)} strokeWidth={9} />
      <polyline className="mv-limb mv-upper lv-upper" points={pts(pose.shoulder, pose.elbow)} />
      <polyline className="mv-limb mv-fore" points={pts(pose.elbow, pose.hand)} />
      <circle className="mv-hand" cx={f(pose.hand.x)} cy={f(pose.hand.y)} r={7} />
    </g>
  );
}

function Ghost({ pose }: { readonly pose: LowerPose }) {
  return (
    <g className="mv-ghost" aria-hidden="true">
      <path d={spinePath(pose)} />
      <polyline points={pts(pose.hip, pose.knee, pose.ankle, pose.toe)} />
      <circle cx={f(pose.head.x)} cy={f(pose.head.y)} r={16} />
    </g>
  );
}

/** Machine parts drawn behind the body. They follow the correct pose so the machine stays put. */
function MachineBack({ id, pose, base }: { readonly id: LowerSvgId; readonly pose: LowerPose; readonly base: LowerPose }) {
  const floor = view.floorY;
  switch (id) {
    case 'squat':
      return null;
    case 'leg_press': {
      const rail = unit({ x: 0, y: 0 }, { x: Math.cos(-38 * Math.PI / 180), y: Math.sin(-38 * Math.PI / 180) });
      const up = { x: -rail.y, y: rail.x };
      const back = backNormal(base);
      const t = unit(base.hip, base.shoulder);
      // The sled rail runs parallel to the feet's path, just below it.
      const railAt = (t: number) => add(add({ x: 118, y: 238 }, rail, t), up, 44);
      const along = Math.hypot(pose.load.x - 118, pose.load.y - 238);
      return (
        <g className="mv-machine">
          <Line a={railAt(56)} b={railAt(230)} />
          <Line a={{ x: 70, y: floor }} b={{ x: 340, y: floor }} />
          <Line a={{ x: 112, y: 262 }} b={{ x: 112, y: floor }} />
          <Line a={railAt(62)} b={{ x: railAt(62).x, y: floor }} />
          <Line a={railAt(210)} b={{ x: railAt(210).x, y: floor }} />
          <Line className="lv-sled" a={add(pose.load, up, 8)} b={railAt(along + 4)} />
          <Line className="lv-pad-line" a={add(add(base.hip, back, 19), t, -8)} b={add(add(base.hip, back, 19), t, 104)} />
          <Line className="lv-pad-line" a={{ x: 86, y: 262 }} b={{ x: 146, y: 254 }} />
        </g>
      );
    }
    case 'leg_extension': {
      const back = backNormal(base);
      const t = unit(base.hip, base.shoulder);
      return (
        <g className="mv-machine">
          <Line a={{ x: 150, y: 240 }} b={{ x: 150, y: floor }} />
          <Line a={{ x: 104, y: floor }} b={{ x: 236, y: floor }} />
          <Line a={{ x: 226, y: 212 }} b={{ x: 226, y: floor }} />
          <Line className="lv-pad-line" a={add(add(base.hip, back, 20), t, -6)} b={add(add(base.hip, back, 20), t, 96)} />
          <Line className="lv-pad-line" a={{ x: 92, y: 233 }} b={{ x: 206, y: 233 }} />
          <Line a={{ x: 130, y: 238 }} b={{ x: 144, y: 238 }} />
        </g>
      );
    }
    case 'leg_curl':
      return (
        <g className="mv-machine">
          <Line a={{ x: 70, y: 244 }} b={{ x: 70, y: floor }} />
          <Line a={{ x: 290, y: 244 }} b={{ x: 290, y: floor }} />
          <Line a={{ x: 40, y: floor }} b={{ x: 330, y: floor }} />
          <Line a={{ x: 104, y: 212 }} b={{ x: 104, y: 244 }} />
          <Line className="lv-pad-line" a={{ x: 82, y: 234 }} b={{ x: 334, y: 234 }} />
          <Line a={{ x: 310, y: 240 }} b={{ x: 326, y: 240 }} />
        </g>
      );
    case 'hip_thrust':
      return (
        <g className="mv-machine">
          <rect className="mv-pad" x={18} y={232} width={96} height={floor - 232} rx={8} />
          <circle className="lv-plate" cx={f(pose.load.x)} cy={f(pose.load.y)} r={36} />
        </g>
      );
  }
}

/** Machine parts drawn over the body: the sled plate, the shin pads and the weights. */
function MachineFront({ id, pose }: { readonly id: LowerSvgId; readonly pose: LowerPose }) {
  switch (id) {
    case 'squat': {
      const { x, y } = pose.load;
      return (
        <g className="lv-weight">
          <rect x={f(x - 9)} y={f(y - 17)} width={18} height={8} rx={3} />
          <rect x={f(x - 3)} y={f(y - 11)} width={6} height={22} />
          <rect x={f(x - 9)} y={f(y + 9)} width={18} height={8} rx={3} />
        </g>
      );
    }
    case 'leg_press': {
      const up = { x: -Math.sin(-38 * Math.PI / 180), y: Math.cos(-38 * Math.PI / 180) };
      return <g className="mv-machine"><Line className="lv-plate-line" a={add(pose.load, up, 18)} b={add(pose.load, up, -44)} /></g>;
    }
    case 'leg_extension':
    case 'leg_curl': {
      const pivot = id === 'leg_extension' ? { x: 204, y: 212 } : { x: 104, y: 212 };
      return (
        <g className="mv-machine">
          <Line className="mv-lever" a={pivot} b={pose.load} />
          <circle className="mv-pivot" cx={pivot.x} cy={pivot.y} r={6} />
          <circle className="lv-roller" cx={f(pose.load.x)} cy={f(pose.load.y)} r={10} />
        </g>
      );
    }
    case 'hip_thrust':
      return <circle className="lv-bar-end" cx={f(pose.load.x)} cy={f(pose.load.y)} r={7} />;
  }
}

function KneeInsetView({ at, kneeIn }: { readonly at: Point2; readonly kneeIn: number }) {
  const now = kneeInset(kneeIn);
  const right = kneeInset(0);
  return (
    <g className="lv-inset" transform={`translate(${at.x} ${at.y})`}>
      <rect width={80} height={100} rx={10} />
      <text x={40} y={14}>Knees, front</text>
      {[0, 1].map((i) => (
        <g key={i}>
          {kneeIn > 0 && <polyline className="lv-inset-ghost" points={pts(right.hips[i]!, right.knees[i]!, right.feet[i]!)} />}
          <polyline className="lv-inset-leg" points={pts(now.hips[i]!, now.knees[i]!, now.feet[i]!)} />
          <circle className={kneeIn > 0 ? 'lv-inset-knee lv-inset-knee-in' : 'lv-inset-knee'} cx={f(now.knees[i]!.x)} cy={f(now.knees[i]!.y)} r={4.5} />
          <ellipse className="mv-shoe" cx={f(now.feet[i]!.x + (i === 0 ? -3 : 3))} cy={f(now.feet[i]!.y + 4)} rx={7} ry={4} />
        </g>
      ))}
    </g>
  );
}

export function LowerFigure({ id, pose, ghost, glow, spots, label }: Props) {
  const gradient = `${useId().replace(/:/g, '')}-${glow.kind}`;
  const inset = lowerExercises[id].inset;
  return (
    <svg className="mv-svg lv-svg" viewBox={`0 0 ${view.width} ${view.height}`} role="img" aria-label={label}>
      <defs>
        <radialGradient id={gradient}>
          <stop offset="0%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.95} />
          <stop offset="55%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.5} />
          <stop offset="100%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse className="mv-floor" cx={180} cy={view.floorY + 6} rx={168} ry={14} />
      <MachineBack id={id} pose={pose} base={ghost ?? pose} />
      <Body pose={pose} />
      <MachineFront id={id} pose={pose} />
      {ghost && <Ghost pose={ghost} />}
      <g className="mv-glow" aria-hidden="true">
        {spots.map((spot, index) => (
          <g key={`${spot.region}-${index}`} className={spot.behind ? 'mv-spot mv-spot-behind' : 'mv-spot'}>
            <ellipse cx={f(spot.cx)} cy={f(spot.cy)} rx={spot.rx * 1.6} ry={spot.ry * 1.6} fill={`url(#${gradient})`} />
            {spot.behind && <ellipse className={`mv-behind-ring mv-ring-${glow.kind}`} cx={f(spot.cx)} cy={f(spot.cy)} rx={spot.rx} ry={spot.ry} />}
          </g>
        ))}
      </g>
      {inset && <KneeInsetView at={inset} kneeIn={pose.kneeIn} />}
    </svg>
  );
}
