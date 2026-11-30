import { useEffect, useRef, useState } from 'react';
import { chestDayPlan } from '../../src/domain/chestDayPlan';
import { labelFeltRegion, sameFeltRegion, toggleFeltRegion, type FeltRegion } from '../../src/domain/bodyRegionConcern';
import { GroundedCoachDecisionSchema, GroundedCoachRequestSchema, type GroundedCoachDecision } from '../../src/domain/groundedCoachDecision';
import {
  classifyUtterance, cueForSetStart, cueFromCoach, defaultLoopCue, emptyLoopMemory, fallbackChips, loopLines, markHelpful,
  markStillOff, priorOutcomesFor, regionsInReport, registerMiss, stillOffRequestWords, withTrialCue,
  type LoopCue, type LoopMemory, type LoopUtterance, type StillOffPlan,
} from '../../src/domain/pecFlyVoiceLoop';
import { WorkoutTurnDecisionSchema, WorkoutTurnRequestSchema } from '../../src/domain/workoutTurnContract';
import { applyWorkoutTurn, buildWorkoutTurnContext } from '../../src/engine/workoutTurn';
import { createWorkoutState, deterministicCues, getCurrentSet, getRestRemainingSec, transitionWorkout, type WorkoutEvent, type WorkoutState } from '../../src/engine/workoutMachine';
import { browserSpeechAvailable, listenOnce, type BrowserListenSession } from './browserSpeech';
import { startVoiceCapture, type VoiceCaptureSession } from './voiceCapture';
import { VoiceOutput, playTick } from './voiceOutput';
import { loadLoopMemory, loadWorkout, saveLoopMemory, saveWorkout } from './workoutStore';

interface ServiceConfig { coachReady: boolean; sttReady: boolean; ttsReady: boolean }
const offline: ServiceConfig = { coachReady: false, sttReady: false, ttsReady: false };
// A cue that arrives later than this is no longer "between reps"; the cached cue plays instead.
const coachDeadlineMs = 6_000;
const zones: readonly { label: string; region: FeltRegion }[] = [
  { label: 'Chest', region: { muscle: 'chest', side: 'center', view: 'front' } },
  { label: 'Shoulder', region: { muscle: 'shoulders', side: 'center', view: 'front' } },
  { label: 'Arms', region: { muscle: 'biceps', side: 'center', view: 'front' } },
  { label: 'Triceps', region: { muscle: 'triceps', side: 'center', view: 'back' } },
  { label: 'Upper back', region: { muscle: 'lats', side: 'center', view: 'back' } },
];
const phaseName: Record<WorkoutState['phase'], string> = {
  idle: 'Ready to begin', briefing: 'Ready for set', active_set: 'Set in progress',
  post_set_checkin: 'Set complete', resting: 'Resting', troubleshooting: 'Checking form', completed: 'Session complete',
};
function clock(seconds: number) { const n = Math.max(0, Math.ceil(seconds)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; }

type CoachOutcome<T> = { readonly kind: 'ok'; readonly value: T } | { readonly kind: 'failed' } | { readonly kind: 'stale' };

export function VoiceWorkoutApp() {
  const [workout, setWorkout] = useState<WorkoutState>(() => createWorkoutState(chestDayPlan));
  const stateRef = useRef(workout);
  const memoryRef = useRef<LoopMemory>(emptyLoopMemory);
  const [regions, setRegions] = useState<FeltRegion[]>([]);
  const regionsRef = useRef<FeltRegion[]>([]);
  const [config, setConfig] = useState<ServiceConfig>(offline);
  const configRef = useRef<ServiceConfig>(offline);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [status, setStatus] = useState('Ready when you are');
  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState('');
  const [cue, setCue] = useState<string>(defaultLoopCue.text);
  const [timing, setTiming] = useState('');
  const [listening, setListening] = useState(false);
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(false);
  const [showChips, setShowChips] = useState(false);
  const misses = useRef(0);
  const currentCue = useRef<LoopCue>(defaultLoopCue);
  const lastReport = useRef('');
  const generation = useRef(0);
  const capture = useRef<VoiceCaptureSession | null>(null);
  const listen = useRef<BrowserListenSession | null>(null);
  const captureStarting = useRef(false);
  const requestAbort = useRef<AbortController | null>(null);
  const voice = useRef(new VoiceOutput());

  useEffect(() => {
    let active = true;
    void Promise.all([loadWorkout(), loadLoopMemory()]).then(([saved, memory]) => {
      if (!active) return;
      stateRef.current = saved; setWorkout(saved);
      memoryRef.current = memory; currentCue.current = cueForSetStart(memory); setLoaded(true);
    }).catch(() => { if (active) { setStatus('Local storage unavailable'); setLoaded(true); } });
    void fetch('/api/config').then((response) => response.json()).then((value: ServiceConfig) => {
      const next = { coachReady: Boolean(value.coachReady), sttReady: Boolean(value.sttReady), ttsReady: Boolean(value.ttsReady) };
      if (active) { configRef.current = next; setConfig(next); }
    }).catch(() => {});
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => { active = false; window.clearInterval(timer); capture.current?.cancel(); listen.current?.cancel(); voice.current.stop(); requestAbort.current?.abort(); };
  }, []);

  useEffect(() => {
    const state = stateRef.current;
    if (!loaded || state.phase !== 'resting' || state.restEndsAtMs === null || now < state.restEndsAtMs) return;
    commit([{ type: 'REST_COMPLETE', atMs: now }]);
  }, [loaded, now]);

  function commit(actions: WorkoutEvent[]): WorkoutState {
    let next = stateRef.current;
    for (const action of actions) next = transitionWorkout(next, action);
    if (next !== stateRef.current) {
      stateRef.current = next; setWorkout(next);
      void saveWorkout(next).catch(() => setStatus('Could not save this workout'));
    }
    return next;
  }

  function remember(memory: LoopMemory) {
    memoryRef.current = memory;
    void saveLoopMemory(memory).catch(() => setStatus('Could not save cue memory'));
  }

  function ask(value: boolean) { askingRef.current = value; setAsking(value); }

  function say(text: string) {
    setCue(text);
    void voice.current.speak(text, configRef.current.ttsReady).then((result) => {
      if (result) setTiming(`${result.source} voice · first audio ${Math.round(result.requestToFirstAudioMs ?? 0)} ms · to silence ${Math.round(result.requestToSilenceMs)} ms`);
    });
  }

  /** A tap stops speech, any pending coach call, and any open mic. */
  function interrupt() {
    generation.current += 1;
    capture.current?.cancel(); capture.current = null;
    listen.current?.cancel(); listen.current = null;
    captureStarting.current = false; setListening(false);
    requestAbort.current?.abort(); requestAbort.current = null;
    voice.current.stop();
  }

  async function callCoach<T>(route: 'grounded-coach' | 'workout-turn', request: unknown, parse: (value: unknown) => T, turn: number): Promise<CoachOutcome<T>> {
    if (!configRef.current.coachReady) return { kind: 'failed' };
    const abort = new AbortController(); requestAbort.current = abort;
    const deadline = window.setTimeout(() => abort.abort(), coachDeadlineMs);
    const startedAt = Date.now();
    setStatus('Coach is thinking');
    try {
      const response = await fetch('/api/coach', { method: 'POST', signal: abort.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ route, request }) });
      const payload = await response.json() as { decision?: unknown };
      if (turn !== generation.current) return { kind: 'stale' };
      setTiming(`Coach round trip ${Date.now() - startedAt} ms`);
      if (!response.ok) return { kind: 'failed' };
      return { kind: 'ok', value: parse(payload.decision) };
    } catch {
      return turn === generation.current ? { kind: 'failed' } : { kind: 'stale' };
    } finally {
      window.clearTimeout(deadline);
      if (requestAbort.current === abort) requestAbort.current = null;
    }
  }

  function groundedRequest(words: string, felt: FeltRegion[]) {
    const state = stateRef.current;
    return GroundedCoachRequestSchema.parse({
      mode: 'form_adjustment',
      exercise: { id: state.plan.exerciseId, name: 'Seated pec fly', target: 'chest' },
      setContext: {
        sessionId: state.sessionStartedAtMs === null ? null : `web:${state.sessionStartedAtMs}`,
        setNumber: Math.min(state.nextSetIndex + 1, state.plan.sets.length),
        phase: state.phase === 'idle' || state.phase === 'completed' ? 'briefing' : state.phase,
      },
      report: { userWords: words.slice(0, 300), feltRegions: felt },
      priorOutcomes: priorOutcomesFor(memoryRef.current),
    });
  }

  function stopForPain() {
    interrupt();
    commit([{ type: 'PAIN_REPORTED', atMs: Date.now() }]);
    ask(false); setShowChips(false); misses.current = 0;
    say(loopLines.pain); setStatus('Set stopped for pain');
  }

  /** Asks the coach for one cue; any failure plays a cached cue so the user always hears one. */
  async function deliverCue(words: string, felt: FeltRegion[], plan: StillOffPlan | null, turn: number) {
    const outcome = await callCoach<GroundedCoachDecision>('grounded-coach', groundedRequest(words, felt), (value) => GroundedCoachDecisionSchema.parse(value), turn);
    if (outcome.kind === 'stale') return;
    if (outcome.kind === 'ok' && outcome.value.decision === 'stop') { stopForPain(); return; }
    const { cue: next, usedCoach } = cueFromCoach(memoryRef.current, outcome.kind === 'ok' ? outcome.value : null, plan);
    currentCue.current = next;
    remember(withTrialCue(memoryRef.current, next));
    say(next.text);
    setStatus(usedCoach ? 'Cue delivered' : outcome.kind === 'failed' ? 'Coach unavailable · cached cue played' : 'Cached cue played');
  }

  async function act(kind: LoopUtterance, words: string, turn: number) {
    if (kind === 'pain') { stopForPain(); return; }
    // A bare yes or no with no open question carries no report.
    if (kind === 'unclear' || ((kind === 'yes' || kind === 'no') && !askingRef.current)) {
      const miss = registerMiss(misses.current);
      misses.current = miss.misses; setShowChips(miss.showChips);
      say(miss.line); setStatus(miss.showChips ? 'Tap a chip' : 'Say it again');
      return;
    }
    misses.current = 0; setShowChips(false);

    if (askingRef.current && (kind === 'yes' || kind === 'no' || kind === 'skip')) {
      ask(false);
      if (kind === 'yes') { remember(markHelpful(memoryRef.current, currentCue.current)); say(loopLines.helpfulSaved); setStatus('Helpful cue saved'); return; }
      if (kind === 'skip') { say(loopLines.skipped); setStatus('Check-in skipped'); return; }
      const { memory, plan } = markStillOff(memoryRef.current, currentCue.current);
      remember(memory);
      setStatus(plan.kind === 'new_analogy' ? 'Trying a new analogy' : 'Trying a new action');
      await deliverCue(stillOffRequestWords(plan, lastReport.current), regionsInReport(lastReport.current), plan, turn);
      return;
    }

    const state = stateRef.current;
    const atMs = Date.now();
    if (kind === 'done') {
      if (state.phase !== 'active_set') { say(loopLines.noSet); setStatus('No set running'); return; }
      commit([{ type: 'COMPLETE_SET', atMs, reps: getCurrentSet(state)?.targetReps ?? 0 }]);
      ask(true); say(loopLines.feelQuestion); setStatus('Did you feel it in your chest?');
      return;
    }
    if (kind === 'start_set') {
      if (state.phase === 'active_set') { say(currentCue.current.text); setStatus(phaseName.active_set); return; }
      ask(false);
      const events: WorkoutEvent[] = [];
      if (state.phase === 'idle') events.push({ type: 'START_BRIEFING', atMs });
      if (state.phase === 'post_set_checkin') events.push({ type: 'START_REST', atMs }, { type: 'SKIP_REST', atMs });
      if (state.phase === 'resting') events.push({ type: 'SKIP_REST', atMs });
      events.push({ type: 'START_SET', atMs });
      const next = commit(events);
      if (next.phase !== 'active_set') {
        say(getCurrentSet(next) ? 'That action is not available right now.' : loopLines.setsFinished);
        setStatus(phaseName[next.phase]); return;
      }
      const opening = cueForSetStart(memoryRef.current);
      currentCue.current = opening;
      say(opening.text); setStatus(phaseName.active_set);
      return;
    }
    if (kind === 'skip') {
      if (state.phase === 'resting') { commit([{ type: 'SKIP_REST', atMs }]); say(deterministicCues.rest_complete); setStatus(phaseName.briefing); }
      else setStatus('Nothing to skip');
      return;
    }
    if (kind === 'report') {
      if (state.phase === 'completed') { say(loopLines.setsFinished); return; }
      if (state.phase === 'idle') commit([{ type: 'START_BRIEFING', atMs }]);
      const heard = regionsInReport(words);
      const felt = heard.length ? heard : regionsRef.current;
      if (heard.length) { regionsRef.current = heard; setRegions(heard); }
      lastReport.current = words;
      await deliverCue(words, felt, null, turn);
      return;
    }
    // A question that is not a form report goes to the workout-turn coach.
    const outcome = await callCoach('workout-turn', WorkoutTurnRequestSchema.parse({
      transcript: words, context: buildWorkoutTurnContext(state, Date.now(), getCurrentSet(state)?.targetReps ?? 0),
    }), (value) => WorkoutTurnDecisionSchema.parse(value), turn);
    if (outcome.kind === 'stale') return;
    if (outcome.kind === 'failed') { say(defaultLoopCue.text); setStatus('Coach unavailable · cached cue played'); return; }
    const applied = applyWorkoutTurn(stateRef.current, outcome.value, Date.now(), getCurrentSet(stateRef.current)?.targetReps ?? 0);
    if (applied.event) commit([applied.event]);
    say(applied.spokenCue); setStatus(applied.accepted ? 'Answered' : 'Action unavailable');
  }

  /** Every input (voice, typed text, chip, button) goes through one classifier. */
  async function handleWords(words: string, turn = generation.current) {
    if (turn !== generation.current) return;
    setTranscript(words);
    await act(classifyUtterance(words, askingRef.current), words, turn);
  }

  /** A tap from a button: stop whatever is playing, then act. */
  function tapAction(kind: LoopUtterance, words: string) {
    interrupt();
    setTranscript('');
    void act(kind, words, generation.current);
  }

  async function onTalk() {
    if (listen.current) { listen.current.stop(); return; }
    if (capture.current) { await capture.current.stop(); return; }
    if (captureStarting.current) { interrupt(); return; }
    interrupt();
    const turn = generation.current;
    if (configRef.current.sttReady) { await talkWithSarvam(turn); return; }
    if (!browserSpeechAvailable()) { setStatus('Speech input is unavailable in this browser · use the buttons or type'); return; }
    try {
      const session = listenOnce('en-IN');
      listen.current = session; setListening(true); setStatus('Listening · tap again to send');
      const words = await session.result;
      if (turn !== generation.current || words === null) return;
      listen.current = null; setListening(false);
      playTick();
      await handleWords(words, turn);
    } catch { if (turn === generation.current) setStatus('Microphone unavailable · allow the mic or type instead'); }
    finally { if (turn === generation.current) { listen.current = null; setListening(false); } }
  }

  async function talkWithSarvam(turn: number) {
    try {
      setListening(true); setStatus('Listening · tap again to send');
      captureStarting.current = true;
      const session = await startVoiceCapture();
      captureStarting.current = false;
      if (turn !== generation.current) { session.cancel(); return; }
      capture.current = session;
      const result = await session.result;
      capture.current = null; setListening(false);
      if (!result || turn !== generation.current) return;
      playTick();
      const abort = new AbortController(); requestAbort.current = abort;
      setStatus('Transcribing');
      const response = await fetch('/api/stt', { method: 'POST', signal: abort.signal, headers: { 'Content-Type': result.audio.type || 'audio/webm' }, body: result.audio });
      const payload = await response.json() as { transcript?: string };
      if (turn !== generation.current) return;
      requestAbort.current = null;
      setTiming(`Capture ${Math.round(result.durationMs)} ms · STT ${Date.now() - result.stoppedAtMs} ms`);
      await handleWords(response.ok ? payload.transcript ?? '' : '', turn);
    } catch { if (turn === generation.current) setStatus('Microphone or speech service unavailable'); }
    finally { if (turn === generation.current) { captureStarting.current = false; capture.current = null; setListening(false); } }
  }

  function chooseZone(region: FeltRegion) {
    const next = toggleFeltRegion(regionsRef.current, region);
    regionsRef.current = next; setRegions(next);
  }
  function manual(event: WorkoutEvent) { interrupt(); const next = commit([event]); if (next.cueId) say(deterministicCues[next.cueId]); setStatus(phaseName[next.phase]); }
  const current = getCurrentSet(workout);
  const rest = getRestRemainingSec(workout, now);
  const completed = workout.setResults.filter((result) => result.outcome === 'completed').length;
  const canStartSet = !workout.painReported && current && (workout.phase === 'idle' || workout.phase === 'briefing' || workout.phase === 'post_set_checkin' || workout.phase === 'resting');

  return <div className="app-shell voice-first">
    <header className="topbar"><div className="brand"><span className="brand-mark">S</span><span>SPOTTER<span className="brand-ai">AI</span></span></div><span className="prototype-tag">VOICE WORKOUT PROTOTYPE</span></header>
    <main>
      <section className="hero"><div><div className="eyebrow">SEATED PEC FLY · CHEST DAY</div><h1>Talk between sets.</h1><p>One tap to speak. One useful cue. Then get back to lifting.</p></div></section>
      <div className="workspace">
        <section className="main-panel" aria-label="Voice workout">
          <div className="panel-head"><div><div className="eyebrow">CURRENT WORKOUT</div><h2>Seated pec fly</h2></div><span className={`status-pill ${workout.painReported ? 'danger' : ''}`}><span className="status-dot" />{workout.painReported ? 'Stopped for pain' : phaseName[workout.phase]}</span></div>
          <div className="voice-console"><button className={`talk-button ${listening ? 'listening' : ''}`} type="button" onClick={() => void onTalk()} disabled={!loaded}>{listening ? 'Send' : 'Talk'}</button><div><strong>{status}</strong><span>{listening ? 'Speak now. Tap again to send.' : 'Tap to talk. Try “start set”, “I feel it in my shoulder”, “done”, or “pain”.'}</span></div></div>
          <div className="voice-details"><span>{config.sttReady ? 'Sarvam speech' : 'Browser speech (en-IN)'}</span><span>{config.coachReady ? 'Coach connected' : 'Coach offline · cached cues'}</span><span>{config.ttsReady ? 'Sarvam voice' : 'Browser voice'}</span></div>
          <div className="metrics"><div><span>SET</span><strong>{Math.min(workout.nextSetIndex + 1, workout.plan.sets.length)} <small>/ {workout.plan.sets.length}</small></strong><em>{current?.setType ?? 'complete'}</em></div><div><span>TARGET</span><strong>{current?.targetReps ?? '—'} <small>reps</small></strong><em>Move with control</em></div><div><span>{rest !== null ? 'REST LEFT' : workout.phase === 'active_set' ? 'SET TIME' : 'SETS DONE'}</span><strong>{rest !== null ? clock(rest) : workout.activeSetStartedAtMs !== null ? clock((now - workout.activeSetStartedAtMs) / 1000) : String(completed)}</strong><em>Saved locally</em></div></div>
          <div className="cue-card"><div className="eyebrow">LAST SPOKEN</div><p data-testid="last-spoken">“{cue}”</p><button className="replay-button" onClick={() => { interrupt(); say(cue); }}>Hear again</button></div>
          {transcript && <div className="transcript-line"><span>YOU SAID</span> {transcript}</div>}
          {timing && <div className="timing-line">{timing}</div>}
          {asking && <div className="feedback-actions"><span>{loopLines.feelQuestion}</span><button onClick={() => tapAction('yes', 'yes')}>Yes</button><button onClick={() => tapAction('no', 'no')}>No</button><button onClick={() => tapAction('skip', 'skip')}>Skip</button></div>}
          {showChips && <div className="feedback-actions"><span>Where do you feel it?</span>{fallbackChips.map((chip) => <button key={chip.label} className={chip.label === 'Pain' ? 'pain-button' : undefined} onClick={() => { interrupt(); setShowChips(false); void handleWords(chip.words); }}>{chip.label}</button>)}</div>}
          <div className="actions manual-actions">
            {canStartSet && <button className="primary" disabled={!loaded} onClick={() => tapAction('start_set', 'start set')}>Start set</button>}
            {workout.phase === 'active_set' && <button className="primary" onClick={() => tapAction('done', 'done')}>Done</button>}
            {workout.phase === 'resting' && <button onClick={() => tapAction('skip', 'skip rest')}>Skip rest</button>}
            {workout.phase === 'post_set_checkin' && (!current || workout.painReported) && <button className="primary" onClick={() => manual({ type: 'FINISH_WORKOUT', atMs: Date.now() })}>Finish session</button>}
            {workout.phase === 'completed' && <button className="primary" onClick={() => manual({ type: 'RESET' })}>New session</button>}
            {workout.phase !== 'idle' && workout.phase !== 'completed' && !workout.painReported && <button className="pain-button" onClick={() => tapAction('pain', 'pain')}>Pain · stop set</button>}
          </div>
        </section>
        <aside className="coach-panel"><div className="coach-top"><span className="coach-icon">✦</span><div><div className="eyebrow">COACH CONTEXT</div><h2>Where did you feel it?</h2></div></div><p className="coach-description">Tell Spotter or tap an area to correct what it heard. A felt area is your report, not a diagnosis.</p><div className="region-chips">{zones.map(({ label, region }) => <button key={label} aria-pressed={regions.some((item) => sameFeltRegion(item, region))} onClick={() => chooseZone(region)}>{label}</button>)}</div><div className="selected-regions">{regions.length ? regions.map(labelFeltRegion).join(' · ') : 'No area selected'}</div><div className="key-status"><span className={config.coachReady ? 'key-dot ready' : 'key-dot'} />{config.coachReady ? 'Coach ready' : 'Coach offline · cached cues play'}</div><details className="text-fallback"><summary>Type instead</summary><label htmlFor="typed-request">SAY IT IN TEXT</label><textarea id="typed-request" value={typed} onChange={(event) => setTyped(event.target.value)} rows={3} placeholder="I feel it in my shoulder, not chest" /><button className="ask-button" disabled={!typed.trim()} onClick={() => { interrupt(); const words = typed.trim(); setTyped(''); void handleWords(words); }}>Send text</button></details><div className="coach-foot">Pain stops the set. Ask the on-site trainer for help with pain or injury.</div></aside>
      </div>
      <section className="session-strip"><span>SESSION PROGRESS</span><div className="progress-track"><div style={{ width: `${completed / workout.plan.sets.length * 100}%` }} /></div><strong>{completed} of {workout.plan.sets.length} complete</strong></section>
    </main><footer>SPOTTERAI · BUILT FOR THE MOMENT BETWEEN SETS</footer>
  </div>;
}
