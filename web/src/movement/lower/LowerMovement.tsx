import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';

import { bodyRegions, type ExercisePack, type RegionId } from '../../../../src/brain/index.ts';
import { controlsForFaults, glowFor, movementFaults } from '../glow.ts';
import { cycleForPhase, phaseAtCycle } from '../pose.ts';
import type { FigureMovementProps } from '../types.ts';
import { LowerFigure } from './LowerFigure.tsx';
import { lowerExercises, lowerPose, phaseName, type LowerSvgId } from './rig.ts';
import { lowerGlowSpots } from './spots.ts';
import '../movement.css';
import './lower.css';

// Interactive lower-body movement view (SPT-52): the rep animated, the pressure glow, and
// one toggle per fault that bends the pose and moves the glow. Same layout as the pec fly.

/** One rep cycle (start → far end → start), in milliseconds. */
const cycleMs = 3600;

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

const regionNames = (regions: readonly RegionId[]) => regions.map((region) => bodyRegions[region].name).join(', ');

/** The cycle position where a fault is easiest to see. */
export function showcaseCycle(id: LowerSvgId, pack: ExercisePack, faultId: string): number {
  const [control] = controlsForFaults(pack, [faultId]);
  return cycleForPhase(control ? lowerExercises[id].showcase[control] ?? 0.5 : 0.5);
}

function LowerMovement({ id, pack, highlightFaultId }: FigureMovementProps & { readonly id: LowerSvgId }) {
  const faults = movementFaults(pack);
  const reducedMotion = usePrefersReducedMotion();
  const [active, setActive] = useState<readonly string[]>(() => (highlightFaultId ? [highlightFaultId] : []));
  const [cycle, setCycle] = useState(() => (highlightFaultId ? showcaseCycle(id, pack, highlightFaultId) : 0.25));
  const [playing, setPlaying] = useState(!reducedMotion && !highlightFaultId);
  const cycleRef = useRef(cycle);
  cycleRef.current = cycle;

  // A new highlight from the coach replaces whatever the user had toggled.
  useEffect(() => {
    setActive(highlightFaultId ? [highlightFaultId] : []);
    if (highlightFaultId) { setPlaying(false); setCycle(showcaseCycle(id, pack, highlightFaultId)); }
  }, [highlightFaultId, id, pack]);

  useEffect(() => { if (reducedMotion) setPlaying(false); }, [reducedMotion]);

  // Wall-clock animation: position comes from elapsed time, so a stalled tab cannot drift.
  useEffect(() => {
    if (!playing) return undefined;
    const startedAt = performance.now() - cycleRef.current * cycleMs;
    let frame = requestAnimationFrame(function tick(now) {
      setCycle(((now - startedAt) / cycleMs) % 1);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const controls = useMemo(() => controlsForFaults(pack, active), [pack, active]);
  const phase = phaseAtCycle(cycle);
  const pose = useMemo(() => lowerPose(id, phase, controls), [id, phase, controls]);
  const ghost = useMemo(() => (controls.length > 0 ? lowerPose(id, phase) : null), [id, phase, controls]);
  const glow = useMemo(() => glowFor(pack, controls), [pack, controls]);
  const spots = useMemo(() => lowerGlowSpots(glow.regions, pose), [glow, pose]);
  const activeFaults = faults.filter((fault) => glow.faultIds.includes(fault.id));
  const label = glow.kind === 'target'
    ? `${pack.name}, done right, side view. Pressure glows on the ${regionNames(glow.regions).toLowerCase()}.`
    : `${pack.name} with ${activeFaults.map((fault) => fault.name.toLowerCase()).join(' and ')}. Pressure moves to the ${regionNames(glow.regions).toLowerCase()}.`;
  const where = phaseName(id, phase);

  const toggle = (faultId: string) => {
    const on = !active.includes(faultId);
    setActive(on ? [...active, faultId] : active.filter((other) => other !== faultId));
    if (on && !playing) setCycle(showcaseCycle(id, pack, faultId));
  };

  return (
    <section className="mv" aria-label={`${pack.name} movement`}>
      <div className="mv-stage">
        <LowerFigure id={id} pose={pose} ghost={ghost} glow={glow} spots={spots} label={label} />
        <p className={`mv-feel mv-feel-${glow.kind}`}>
          <span className="mv-dot" aria-hidden="true" />
          {glow.kind === 'target' ? 'Feel it in: ' : 'Now you feel it in: '}
          <strong>{regionNames(glow.regions)}</strong>
        </p>
        {ghost && <p className="mv-legend"><span className="mv-ghost-key" aria-hidden="true" /> Dashed lines: the correct position</p>}
      </div>

      <div className="mv-transport">
        <button type="button" className="mv-play" onClick={() => setPlaying(!playing)} aria-pressed={playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <label className="mv-scrub">
          <span className="mv-visually-hidden">Rep position</span>
          <input
            type="range" min={0} max={1000} step={1}
            value={Math.round(cycle * 1000)}
            aria-valuetext={where}
            onChange={(event) => { setPlaying(false); setCycle(Number(event.currentTarget.value) / 1000); }}
          />
        </label>
        <span className="mv-phase" aria-hidden="true">{where}</span>
      </div>

      {faults.length > 0 && (
        <fieldset className="mv-faults">
          <legend>See what goes wrong</legend>
          {faults.map((fault) => (
            <button key={fault.id} type="button" className="mv-fault" aria-pressed={active.includes(fault.id)} onClick={() => toggle(fault.id)}>
              {fault.name}
            </button>
          ))}
        </fieldset>
      )}

      <div className="mv-caption" aria-live="polite">
        {activeFaults.length === 0 ? (
          <>
            <p className="mv-caption-title">Done right</p>
            <p>{pack.how.mentalCue}</p>
          </>
        ) : activeFaults.map((fault) => (
          <div key={fault.id} className="mv-caption-fault">
            <p className="mv-caption-title">{fault.name}</p>
            <p><span className="mv-fix-label">Fix:</span> {fault.fix.focus}</p>
          </div>
        ))}
      </div>
      <p className="mv-note">Illustration only, not a measurement of you.</p>
    </section>
  );
}

/** A registry entry for one lower-body SVG id. */
export function lowerMovementView(id: LowerSvgId): ComponentType<FigureMovementProps> {
  const View = (props: FigureMovementProps) => <LowerMovement id={id} {...props} />;
  View.displayName = `LowerMovement(${id})`;
  return View;
}
