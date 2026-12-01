import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';

import { bodyRegions, type ExercisePack, type RegionId } from '../../../../src/brain/index.ts';
import { controlsForFaults, glowFor, movementFaults } from '../glow.ts';
import { cycleForPhase, phaseAtCycle } from '../pose.ts';
import type { FigureMovementProps } from '../types.ts';
import { upperExercises, type DrawnExercise, type UpperSvgId } from './exercises.ts';
import { showcasePhaseFor, upperGlowSpots, upperPose, upperViewBox } from './model.ts';
import { UpperFigure } from './UpperFigure.tsx';
import '../movement.css';
import './upper.css';

// Interactive upper-body movement view (SPT-51): one animated rep with play/pause and a
// scrubber, the pressure glow on the pack's target regions, and one toggle per fault that
// bends the pose and moves the glow to where the fault puts the pressure.

/** One rep cycle (start → end → start), in milliseconds. */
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

function showcaseCycle(id: UpperSvgId, pack: ExercisePack, faultId: string): number {
  const [control] = controlsForFaults(pack, [faultId]);
  return cycleForPhase(showcasePhaseFor(id, control));
}

export function UpperMovement({ id, pack, highlightFaultId }: FigureMovementProps & { readonly id: UpperSvgId }) {
  const spec: DrawnExercise = upperExercises[id];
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
    if (highlightFaultId) setCycle(showcaseCycle(id, pack, highlightFaultId));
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
  const pose = useMemo(() => upperPose(id, phase, controls), [id, phase, controls]);
  const ghost = useMemo(() => (controls.length > 0 ? upperPose(id, phase) : null), [id, phase, controls]);
  const glow = useMemo(() => glowFor(pack, controls), [pack, controls]);
  const spots = useMemo(() => upperGlowSpots(id, glow.regions, pose), [id, glow, pose]);
  const activeFaults = faults.filter((fault) => glow.faultIds.includes(fault.id));
  const words = spec.phaseWords;
  const phaseWord = phase > 0.66 ? words.end : phase < 0.33 ? words.start : words.moving;
  const label = glow.kind === 'target'
    ? `${pack.name}, done right. Pressure glows on the ${regionNames(glow.regions).toLowerCase()}.`
    : `${pack.name} with ${activeFaults.map((fault) => fault.name.toLowerCase()).join(' and ')}. Pressure moves to the ${regionNames(glow.regions).toLowerCase()}.`;

  const toggle = (faultId: string) => {
    const on = !active.includes(faultId);
    setActive(on ? [...active, faultId] : active.filter((other) => other !== faultId));
    if (on && !playing) setCycle(showcaseCycle(id, pack, faultId));
  };

  return (
    <section className="mv" aria-label={`${pack.name} movement`} data-movement={id}>
      <div className="mv-stage">
        <UpperFigure spec={spec} viewBox={upperViewBox(id)} pose={pose} ghost={ghost} glow={glow} spots={spots} label={label} />
        <p className={`mv-feel mv-feel-${glow.kind}`}>
          <span className="mv-dot" aria-hidden="true" />
          {glow.kind === 'target' ? 'Feel it in: ' : 'Now you feel it in: '}
          <strong>{regionNames(glow.regions)}</strong>
        </p>
        {ghost && <p className="mv-legend"><span className="mv-ghost-key" aria-hidden="true" /> Dashed lines: the correct path</p>}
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
            aria-valuetext={phaseWord}
            onChange={(event) => { setPlaying(false); setCycle(Number(event.currentTarget.value) / 1000); }}
          />
        </label>
        <span className="mv-phase up-phase" aria-hidden="true">{phaseWord}</span>
      </div>

      {faults.length > 0 && (
        <fieldset className="mv-faults">
          <legend>See what goes wrong</legend>
          {faults.map((fault) => (
            <button
              key={fault.id} type="button"
              className="mv-fault" aria-pressed={active.includes(fault.id)}
              onClick={() => toggle(fault.id)}
            >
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

/** A registry entry bound to one SVG id. */
export function upperMovementFor(id: UpperSvgId): ComponentType<FigureMovementProps> {
  function UpperMovementView(props: FigureMovementProps) {
    return <UpperMovement id={id} {...props} />;
  }
  UpperMovementView.displayName = `UpperMovement(${id})`;
  return UpperMovementView;
}
