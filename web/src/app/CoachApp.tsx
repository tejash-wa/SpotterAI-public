import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { bodyAreas, demoMemory, exercisesForArea, packById, type AreaId, type ExercisePack, type SessionPlan } from '../../../src/brain/index.ts';
import { AnatomyHome } from '../anatomy/AnatomyHome';
import '../anatomy/anatomy.css';
import { MovementView } from '../movement/MovementView';
import { createBrowserVoiceCoach } from '../voice/createVoiceCoach';
import { VoiceDock } from '../voice/VoiceDock';
import './coachApp.css';

// SPT-48: the integrated app at `/`. The body figure is the first screen; the voice
// dock and session controls sit underneath. Every decision comes from the
// deterministic brain inside VoiceCoach; this file only wires screens to it.

const { coach, audio, ready } = createBrowserVoiceCoach();

/** Every line an exercise can speak, so its clips are decoded before the user needs them. */
function packLines(pack: ExercisePack): string[] {
  return [pack.how.movement, ...pack.how.position, pack.how.mentalCue,
    ...pack.faults.flatMap((fault) => [fault.probe, fault.fix.focus, fault.fix.analogy])];
}
const warmPack = (exerciseId: string) => { const pack = packById(exerciseId); if (pack) packLines(pack).forEach((line) => audio.prefetch(line)); };
const warmArea = (area: AreaId) => exercisesForArea(area).forEach((pack) => warmPack(pack.id));
const debug = new URLSearchParams(window.location.search).has('debug');
// `?debug` shows the latency panel and exposes the coach so turns can be typed from the console.
if (debug) (window as unknown as { __coach?: typeof coach }).__coach = coach;

function PlanCard({ plan }: { plan: SessionPlan }) {
  return (
    <section className="coach-plan" aria-label="Next session plan">
      <h2>Next {bodyAreas[plan.area].name.toLowerCase()} day</h2>
      <ul>
        {plan.items.map((item) => {
          const pack = packById(item.exerciseId);
          const fault = item.openingFaultId ? pack?.faults.find(({ id }) => id === item.openingFaultId) : null;
          return (
            <li key={item.exerciseId}>
              <strong>{pack?.name ?? item.exerciseId}</strong>
              <span>{item.sets} × {item.reps[0]}–{item.reps[1]}{item.weightKg !== null ? ` at ${item.weightKg} kg` : ''}</span>
              {item.activationSet && <span>Warm-up: {item.activationSet.reps} light reps{item.activationSet.weightKg !== null ? ` at ${item.activationSet.weightKg} kg` : ''}</span>}
              {fault && <span>Open with: {fault.fix.focus}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CoachApp() {
  const snap = useSyncExternalStore(coach.subscribe, coach.getSnapshot);
  const [clipInfo, setClipInfo] = useState('loading voice…');
  const [demoLoaded, setDemoLoaded] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Lets the anatomy sheet sit above the dock instead of behind it.
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', `${dock.offsetHeight}px`));
    observer.observe(dock);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    void ready.then(({ voice, clips, failed }) => setClipInfo(`${clips} clips${failed ? `, ${failed} failed` : ''} · ${voice ?? 'browser voice'}`))
      .catch(() => setClipInfo('browser voice'));
  }, []);

  const { coach: state, sessionActive, lastShow } = snap;
  const highlightFor = (exerciseId: string) => {
    const shownFault = lastShow.exerciseId === exerciseId ? lastShow.faultId : undefined;
    return shownFault ?? (state.exerciseId === exerciseId ? state.faultId ?? undefined : undefined);
  };
  const inSet = state.phase === 'in_set' || state.phase === 'awaiting_probe';

  return (
    <div className="coach-app">
      <AnatomyHome
        onSpeak={(text) => { void coach.say(text); }}
        onStartSession={(area) => { warmArea(area); void coach.startSession(area); }}
        onSelectExercise={(exerciseId) => { warmPack(exerciseId); if (sessionActive) void coach.send({ type: 'select_exercise', exerciseId }); }}
        renderMovement={(exerciseId) => {
          const fault = highlightFor(exerciseId);
          return <MovementView exerciseId={exerciseId} {...(fault ? { highlightFaultId: fault } : {})} />;
        }}
      />

      {lastShow.plan && <PlanCard plan={lastShow.plan} />}

      <div className="coach-dock" ref={dockRef}>
        {sessionActive ? (
          <div className="coach-session" role="group" aria-label="Set controls">
            <span className="coach-session__label">
              {bodyAreas[state.area ?? 'chest'].name} day{state.exerciseId ? ` · ${packById(state.exerciseId)?.name ?? ''}` : ''}{state.setNumber ? ` · set ${state.setNumber}` : ''}
            </span>
            {inSet
              ? <button type="button" onClick={() => void coach.send({ type: 'end_set' })}>Done with set</button>
              : <button type="button" onClick={() => void coach.send({ type: 'start_set' })}>Start set</button>}
            <button type="button" className="coach-session__quiet" onClick={() => void coach.endSession()}>End workout</button>
          </div>
        ) : (
          <div className="coach-session" role="group" aria-label="Demo">
            <button type="button" className="coach-session__quiet" onClick={() => {
              void coach.loadMemory(demoMemory(Date.now())).then(() => setDemoLoaded(true));
            }}>{demoLoaded ? 'Demo history loaded' : 'Load demo history'}</button>
            <a className="coach-session__quiet" href="/about">About</a>
          </div>
        )}
        <VoiceDock coach={coach} clipInfo={clipInfo} showDebug={debug} />
      </div>
    </div>
  );
}
