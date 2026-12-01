import { useEffect, useMemo, useRef, useState } from 'react';

import { bodyRegions, packById, type ExercisePack, type RegionId } from '../../../src/brain/index.ts';
import { controlsForFaults, glowFor, glowSpots, movementFaults } from './glow.ts';
import { PecFlyFigure } from './PecFlyFigure.tsx';
import { movementRegistry } from './registry.ts';
import { cycleForPhase, pecFlyPose, phaseAtCycle, showcasePhase } from './pose.ts';
import './movement.css';

// Interactive movement view for an exercise page (SPT-46). Shows how the movement should
// look, where the pressure should glow, and where it moves when a fault bends the pose.

export interface MovementViewProps {
  readonly exerciseId: string;
  /** Pre-activates this fault, e.g. the one the coach just cued. */
  readonly highlightFaultId?: string | undefined;
}

/** One rep cycle (open → together → open), in milliseconds. */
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

export function MovementView({ exerciseId, highlightFaultId }: MovementViewProps) {
  const pack = packById(exerciseId);
  if (!pack || pack.movementSvg === null) return null;
  if (pack.movementSvg === 'pec_fly') return <PecFlyMovement key={pack.id} pack={pack} highlightFaultId={highlightFaultId} />;
  // Other exercises come from the registry (SPT-51 upper body, SPT-52 lower body).
  const Figure = movementRegistry[pack.movementSvg];
  return Figure ? <Figure key={pack.id} pack={pack} highlightFaultId={highlightFaultId} /> : null;
}

const regionNames = (regions: readonly RegionId[]) => regions.map((region) => bodyRegions[region].name).join(', ');

function PecFlyMovement({ pack, highlightFaultId }: { readonly pack: ExercisePack; readonly highlightFaultId: string | undefined }) {
  const faults = movementFaults(pack);
  const reducedMotion = usePrefersReducedMotion();
  const [active, setActive] = useState<readonly string[]>(() => (highlightFaultId ? [highlightFaultId] : []));
  const [cycle, setCycle] = useState(() => (highlightFaultId ? showcaseCycle(pack, highlightFaultId) : 0.25));
  const [playing, setPlaying] = useState(!reducedMotion);
  const cycleRef = useRef(cycle);
  cycleRef.current = cycle;

  // A new highlight from the coach replaces whatever the user had toggled.
  useEffect(() => {
    setActive(highlightFaultId ? [highlightFaultId] : []);
    if (highlightFaultId) setCycle(showcaseCycle(pack, highlightFaultId));
  }, [highlightFaultId, pack]);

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
  const pose = useMemo(() => pecFlyPose(phase, controls), [phase, controls]);
  const ghost = useMemo(() => (controls.length > 0 ? pecFlyPose(phase) : null), [phase, controls]);
  const glow = useMemo(() => glowFor(pack, controls), [pack, controls]);
  const spots = useMemo(() => glowSpots(glow.regions, pose), [glow, pose]);
  const activeFaults = faults.filter((fault) => glow.faultIds.includes(fault.id));
  const label = glow.kind === 'target'
    ? `${pack.name}, done right. Pressure glows on the ${regionNames(glow.regions).toLowerCase()}.`
    : `${pack.name} with ${activeFaults.map((fault) => fault.name.toLowerCase()).join(' and ')}. Pressure moves to the ${regionNames(glow.regions).toLowerCase()}.`;

  const toggle = (faultId: string) => {
    const on = !active.includes(faultId);
    setActive(on ? [...active, faultId] : active.filter((id) => id !== faultId));
    if (on && !playing) setCycle(showcaseCycle(pack, faultId));
  };

  return (
    <section className="mv" aria-label={`${pack.name} movement`}>
      <div className="mv-stage">
        <PecFlyFigure pose={pose} ghost={ghost} glow={glow} spots={spots} label={label} />
        <p className={`mv-feel mv-feel-${glow.kind}`}>
          <span className="mv-dot" aria-hidden="true" />
          {glow.kind === 'target' ? 'Feel it in: ' : 'Now you feel it in: '}
          <strong>{regionNames(glow.regions)}</strong>
        </p>
        {ghost && <p className="mv-legend"><span className="mv-ghost-key" aria-hidden="true" /> Dashed arms: the correct path</p>}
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
            aria-valuetext={phase > 0.66 ? 'Handles together' : phase < 0.33 ? 'Handles open' : 'Handles moving'}
            onChange={(event) => { setPlaying(false); setCycle(Number(event.currentTarget.value) / 1000); }}
          />
        </label>
        <span className="mv-phase" aria-hidden="true">{phase > 0.66 ? 'Together' : phase < 0.33 ? 'Open' : 'Moving'}</span>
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

function showcaseCycle(pack: ExercisePack, faultId: string): number {
  const [control] = controlsForFaults(pack, [faultId]);
  return cycleForPhase(control ? showcasePhase[control] ?? 0.5 : 0.5);
}
