import { useId } from 'react';

import type { Glow, GlowSpot } from './glow.ts';
import { project, view, type ArmPose, type PecFlyPose, type Point3 } from './pose.ts';

// Original, illustrative front view of a seated figure on a pec deck (SPT-46).
// Drawn from the pure pose; it is not a measurement of the user.

interface Props {
  readonly pose: PecFlyPose;
  /** The correct pose at the same phase, outlined when a fault is active. */
  readonly ghost: PecFlyPose | null;
  readonly glow: Glow;
  readonly spots: readonly GlowSpot[];
  readonly label: string;
}

const p = (point: Point3) => project(point);
const pt = (point: Point3) => { const { x, y } = p(point); return `${x.toFixed(1)},${y.toFixed(1)}`; };
const at = (x: number, y: number, z: number): Point3 => ({ x, y, z });

function Machine({ pose }: { readonly pose: PecFlyPose }) {
  const top = -100;
  const floor = 210;
  const beamL = p(at(-82, top, -24));
  const beamR = p(at(82, top, -24));
  const footL = p(at(-82, floor, -24));
  const footR = p(at(82, floor, -24));
  const padTop = p(at(0, -80, -14));
  const padBottom = p(at(0, 122, -14));
  const seat = p(at(0, 124, 18));
  return (
    <g className="mv-machine">
      <line x1={beamL.x} y1={beamL.y} x2={footL.x} y2={footL.y} />
      <line x1={beamR.x} y1={beamR.y} x2={footR.x} y2={footR.y} />
      <line x1={beamL.x} y1={beamL.y} x2={beamR.x} y2={beamR.y} />
      <rect className="mv-pad" x={padTop.x - 52} y={padTop.y} width={104} height={padBottom.y - padTop.y} rx={18} />
      <ellipse className="mv-pad" cx={seat.x} cy={seat.y} rx={60} ry={16} />
      <line x1={seat.x} y1={seat.y + 12} x2={seat.x} y2={footL.y} />
      {[pose.left, pose.right].map((arm) => <Pivot key={arm.shoulder.x} arm={arm} top={top} />)}
    </g>
  );
}

const gripOf = (arm: ArmPose): Point3 => ({
  x: (arm.wrist.x + arm.hand.x) / 2, y: (arm.wrist.y + arm.hand.y) / 2, z: (arm.wrist.z + arm.hand.z) / 2,
});

/** The swinging lever from the top pivot down to the handle the hand holds. */
function Pivot({ arm, top }: { readonly arm: ArmPose; readonly top: number }) {
  const side = Math.sign(arm.shoulder.x);
  const pivot = p(at(side * 46, top + 4, -10));
  const grip = gripOf(arm);
  const handleTop = p({ ...grip, y: grip.y - 20 });
  return (
    <g>
      <circle className="mv-pivot" cx={pivot.x} cy={pivot.y} r={6} />
      <line className="mv-lever" x1={pivot.x} y1={pivot.y} x2={handleTop.x} y2={handleTop.y} />
    </g>
  );
}

function Arm({ arm }: { readonly arm: ArmPose }) {
  const grip = gripOf(arm);
  const handleTop = p({ ...grip, y: grip.y - 20 });
  const handleBottom = p({ ...grip, y: grip.y + 20 });
  const hand = p(grip);
  return (
    <g className={isBehind(arm) ? 'mv-arm mv-arm-behind' : 'mv-arm'}>
      <polyline className="mv-limb mv-upper" points={`${pt(arm.shoulder)} ${pt(arm.elbow)}`} />
      <polyline className="mv-limb mv-fore" points={`${pt(arm.elbow)} ${pt(arm.wrist)} ${pt(arm.hand)}`} />
      <line className="mv-handle" x1={handleTop.x} y1={handleTop.y} x2={handleBottom.x} y2={handleBottom.y} />
      <circle className="mv-hand" cx={hand.x} cy={hand.y} r={8.5} />
    </g>
  );
}

/** Arm segments that swing behind the torso are drawn first so the body covers them. */
const isBehind = (arm: ArmPose) => (arm.shoulder.z + arm.elbow.z) / 2 < -6;

/** Dashed outline of the correct arms, shown while a fault bends the pose. */
function GhostArms({ pose }: { readonly pose: PecFlyPose }) {
  return (
    <g className="mv-ghost" aria-hidden="true">
      {[pose.left, pose.right].map((arm) => {
        const grip = p(gripOf(arm));
        const shoulder = p(arm.shoulder);
        return (
          <g key={arm.shoulder.x}>
            <circle cx={shoulder.x} cy={shoulder.y + 3} r={13} />
            <polyline points={`${pt(arm.shoulder)} ${pt(arm.elbow)} ${pt(arm.wrist)} ${pt(arm.hand)}`} />
            <circle cx={grip.x} cy={grip.y} r={8.5} />
          </g>
        );
      })}
    </g>
  );
}

function Body({ pose }: { readonly pose: PecFlyPose }) {
  const ls = pose.left.shoulder;
  const rs = pose.right.shoulder;
  const torso = [
    at(ls.x - 6, ls.y + 6, ls.z), at(-38, 34, 0), at(-31, 96, 0), at(-34, 120, 0),
    at(34, 120, 0), at(31, 96, 0), at(38, 34, 0), at(rs.x + 6, rs.y + 6, rs.z),
    at(rs.x - 10, rs.y - 9, rs.z), at(9, pose.neck.y, pose.neck.z), at(-9, pose.neck.y, pose.neck.z), at(ls.x + 10, ls.y - 9, ls.z),
  ].map(pt).join(' ');
  const chest = (side: 1 | -1) => {
    const a = p(at(side * 3, ls.y + 12, ls.z / 2 + 4));
    const b = p(at(side * 34, ls.y + 26, ls.z / 2));
    const c = p(at(side * 6, 48, 4));
    return `M${a.x},${a.y} Q${b.x},${b.y - 8} ${b.x - side * 4},${b.y + 10} Q${c.x + side * 16},${c.y + 6} ${c.x},${c.y}`;
  };
  const head = p(pose.head);
  const neck = p(pose.neck);
  return (
    <g>
      {[-1, 1].map((side) => {
        const hip = at(side * 20, 118, 4);
        const knee = at(side * 28, 122, 60);
        const ankle = at(side * 30, 184, 66);
        const foot = p(at(side * 34, 190, 80));
        return (
          <g key={side}>
            <polyline className="mv-leg" points={`${pt(hip)} ${pt(knee)}`} />
            <polyline className="mv-limb mv-shin" points={`${pt(knee)} ${pt(ankle)}`} />
            <ellipse className="mv-shoe" cx={foot.x} cy={foot.y} rx={14} ry={7} />
          </g>
        );
      })}
      <line className="mv-limb mv-neck" x1={neck.x} y1={neck.y} x2={head.x} y2={head.y + 14} />
      <polygon className="mv-torso" points={torso} />
      <path className="mv-chest-line" d={chest(-1)} />
      <path className="mv-chest-line" d={chest(1)} />
      {[ls, rs].map((shoulder) => { const s = p(shoulder); return <circle key={shoulder.x} className="mv-delt" cx={s.x} cy={s.y + 3} r={13} />; })}
      <circle className="mv-head" cx={head.x} cy={head.y} r={21} />
      <path className="mv-hair" d={`M${head.x - 21},${head.y - 2} Q${head.x - 18},${head.y - 26} ${head.x},${head.y - 22} Q${head.x + 18},${head.y - 26} ${head.x + 21},${head.y - 2} Q${head.x},${head.y - 12} ${head.x - 21},${head.y - 2}Z`} />
    </g>
  );
}

export function PecFlyFigure({ pose, ghost, glow, spots, label }: Props) {
  const id = useId().replace(/:/g, '');
  const gradient = `${id}-${glow.kind}`;
  const arms = [pose.left, pose.right];
  return (
    <svg className="mv-svg" viewBox={`0 0 ${view.width} ${view.height}`} role="img" aria-label={label}>
      <defs>
        <radialGradient id={gradient}>
          <stop offset="0%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.95} />
          <stop offset="55%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0.5} />
          <stop offset="100%" className={`mv-glow-stop mv-glow-${glow.kind}`} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse className="mv-floor" cx={view.originX} cy={view.originY + 222} rx={130} ry={18} />
      <Machine pose={pose} />
      {arms.filter(isBehind).map((arm) => <Arm key={arm.shoulder.x} arm={arm} />)}
      <Body pose={pose} />
      {arms.filter((arm) => !isBehind(arm)).map((arm) => <Arm key={arm.shoulder.x} arm={arm} />)}
      {ghost && <GhostArms pose={ghost} />}
      <g className="mv-glow" aria-hidden="true">
        {spots.map((spot, index) => (
          <g key={`${spot.region}-${index}`} className={spot.behind ? 'mv-spot mv-spot-behind' : 'mv-spot'}>
            <ellipse cx={spot.cx} cy={spot.cy} rx={spot.rx * 1.6} ry={spot.ry * 1.6} fill={`url(#${gradient})`} />
            {spot.behind && <ellipse className={`mv-behind-ring mv-ring-${glow.kind}`} cx={spot.cx} cy={spot.cy} rx={spot.rx} ry={spot.ry} />}
          </g>
        ))}
      </g>
    </svg>
  );
}
