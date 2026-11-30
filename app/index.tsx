import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useFocusEffect, useRouter, type Href } from 'expo-router';
import {
  AppState,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  createChestWorkout,
  createExerciseWorkout,
  loadLatestChestWorkout,
  readWorkoutEventTrail,
  recordWorkoutEvent,
  type ChestWorkout,
} from '../src/db/chestWorkoutStore';
import { openWorkoutDatabase } from '../src/db/workoutStore';
import { readRecentFormCheckEventsForExercise } from '../src/db/formConcernStore';
import { claimProactiveOpportunity, saveProactiveDecision, takeProactiveCue } from '../src/db/proactiveCoachStore';
import { discoveryExercises } from '../src/domain/exerciseDiscovery';
import { summarizeFormCheckAttempts } from '../src/domain/formCheckHistory';
import { proactiveOpportunity } from '../src/domain/proactiveCoach';
import { handleWorkoutRequest } from '../src/engine/handleWorkoutRequest';
import {
  androidFocusSpeaker,
  listenForAndroidWorkoutRequest,
  prepareAndroidWorkoutVoice,
  type WorkoutRecognizerId,
} from '../src/ports/androidWorkoutVoice';
import { requestWorkoutTurn } from '../src/ports/workoutTurn';
import { requestProactiveCoach } from '../src/ports/proactiveCoach';
import {
  deterministicCues,
  getCadencePrediction,
  getCurrentSet,
  getDueCue,
  getRestRemainingSec,
  getSetElapsedSec,
  type WorkoutEvent,
} from '../src/engine/workoutMachine';

function newSessionId(): string {
  return `chest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function secondsLabel(seconds: number | null): string {
  if (seconds === null) return '—';
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const phaseLabels = {
  idle: 'Ready to start',
  briefing: 'Set preparation',
  active_set: 'Set in progress',
  post_set_checkin: 'Set check-in',
  resting: 'Resting',
  troubleshooting: 'Setup check',
  completed: 'Workout complete',
} as const;

function ActionButton({
  label,
  onPress,
  disabled = false,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, styles[`button_${tone}`], disabled && styles.buttonDisabled]}
    >
      <Text style={[styles.buttonText, tone !== 'primary' && styles.buttonTextLight]}>{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const [database, setDatabase] = useState<SQLiteDatabase | null>(null);
  const [workout, setWorkout] = useState<ChestWorkout | null>(null);
  const [status, setStatus] = useState('Opening local workout database…');
  const [nowMs, setNowMs] = useState(0);
  const [repsSelection, setRepsSelection] = useState<{ setId: string; value: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestText, setRequestText] = useState('');
  const [liveCue, setLiveCue] = useState<string | null>(null);
  const [turnTimingMs, setTurnTimingMs] = useState<number | null>(null);
  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceRecognizer, setVoiceRecognizer] = useState<WorkoutRecognizerId>('android-default');
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceTiming, setVoiceTiming] = useState<{
    captureMs: number; decodeMs: number; coachingMs: number;
    ttsStartMs: number; ttsDurationMs: number; requestToSilenceMs: number;
  } | null>(null);
  const busyRef = useRef(false);
  const requestGenerationRef = useRef(0);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    openWorkoutDatabase()
      .then(async (db) => {
        const saved = await loadLatestChestWorkout(db);
        if (!mounted) return;
        setDatabase(db);
        setWorkout(saved ?? createChestWorkout(newSessionId()));
        setLiveCue(null);
        setRepsSelection(null);
        setNowMs(Date.now());
        setStatus(saved ? 'Workout restored from this phone.' : 'Local workout ready.');
      })
      .catch((error: unknown) => {
        if (mounted) setStatus(`Local database error: ${String(error)}`);
      });
    return () => { mounted = false; };
  }, []));

  useEffect(() => {
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNowMs(Date.now());
    });
    return () => {
      clearInterval(clock);
      appState.remove();
    };
  }, []);

  // Prepare at rest, while the user is silent. A slow response never interrupts an active set.
  useEffect(() => {
    if (!database || !workout || workout.state.phase !== 'resting' ||
        !process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL) return;
    let cancelled = false;
    const sessionId = workout.sessionId;
    const setNumber = workout.state.nextSetIndex + 1;
    void (async () => {
      try {
        const history = summarizeFormCheckAttempts(await readRecentFormCheckEventsForExercise(database, workout.state.plan.exerciseId));
        const request = proactiveOpportunity(workout.state, sessionId, history);
        if (!request || cancelled || !(await claimProactiveOpportunity(database, sessionId, setNumber))) return;
        const result = await requestProactiveCoach(request);
        await saveProactiveDecision(database, sessionId, setNumber, result.decision, result.modelId, result.requestMs);
      } catch (error) {
        if (!cancelled) setStatus(`Next-set cue unavailable: ${String(error)} Manual controls still work.`);
      }
    })();
    return () => { cancelled = true; };
  }, [database, workout]);

  // The next briefing is the sole delivery boundary. SQLite prevents a repeat after reopening.
  useEffect(() => {
    if (!database || !workout || workout.state.phase !== 'briefing' ||
        workout.state.nextSetIndex === 0 || workout.state.painReported ||
        !process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL) return;
    let cancelled = false;
    void (async () => {
      try {
        if (busyRef.current) return;
        const decision = await takeProactiveCue(database, workout.sessionId, workout.state.nextSetIndex + 1);
        if (!decision?.speak || !decision.spokenCue || cancelled) return;
        setLiveCue(decision.spokenCue);
        const { default: focus } = await import('../modules/spotter-audio-focus/src');
        await focus.prepare();
        await androidFocusSpeaker.speak(decision.spokenCue);
        if (!cancelled) setStatus('Next-set cue complete.');
      } catch (error) {
        if (!cancelled) setStatus(`Next-set cue could not play: ${String(error)}`);
      }
    })();
    return () => { cancelled = true; };
  }, [database, workout]);

  async function send(event: WorkoutEvent) {
    if (!database || !workout || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const next = await recordWorkoutEvent(database, workout, event, Date.now());
      setWorkout(next);
      setNowMs(Date.now());
      setStatus('Saved on this phone.');
    } catch (error) {
      setStatus(`Could not save action: ${String(error)}`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function openFormCheck() {
    if (!database || !workout || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const next = await recordWorkoutEvent(database, workout, { type: 'FORM_CONCERN', report: {} }, Date.now());
      setWorkout(next);
      router.push({ pathname: '/body-map', params: {
        formExerciseId: workout.state.plan.exerciseId,
        formConcernId: `form-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      } });
    } catch (error) {
      setStatus(`Could not open form check: ${String(error)}`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function exportTrail() {
    if (!database || !workout) return;
    try {
      const events = await readWorkoutEventTrail(database, workout.sessionId);
      await Share.share({
        title: 'SpotterAI workout event trail',
        message: JSON.stringify({
          sessionId: workout.sessionId,
          exportedAt: new Date().toISOString(),
          events: events.map((row) => ({
            id: row.id,
            event: JSON.parse(row.event_json) as WorkoutEvent,
            requestedAtMs: row.requested_at_ms,
            recordedAtMs: row.recorded_at_ms,
            writeDurationMs: row.write_duration_ms,
          })),
        }, null, 2),
      });
    } catch (error) {
      setStatus(`Could not export event trail: ${String(error)}`);
    }
  }

  async function submitWorkoutRequest() {
    if (!database || !workout || !requestText.trim() || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const generation = ++requestGenerationRef.current;
    const transcript = requestText.trim();
    try {
      const current = getCurrentSet(workout.state);
      const selectedReps = current && repsSelection?.setId === current.id
        ? repsSelection.value : current?.targetReps ?? 0;
      const result = await handleWorkoutRequest(workout.state, transcript, selectedReps, {
        decide: requestWorkoutTurn,
        shouldContinue: () => generation === requestGenerationRef.current,
        onCueReady: setLiveCue,
        persist: async (event) => {
          const latest = await loadLatestChestWorkout(database) ?? workout;
          const next = await recordWorkoutEvent(database, latest, event, Date.now());
          if (next === latest) throw new Error('Workout state changed before the action could be saved.');
          setWorkout(next);
          return next.state;
        },
      });
      setLiveCue(result.cue);
      setTurnTimingMs(result.requestMs);
      setRequestText('');
      setStatus(result.accepted ? 'Workout request handled.' : 'Action unavailable in this phase.');
    } catch (error) {
      if (generation === requestGenerationRef.current) {
        setStatus(`Live coaching unavailable: ${String(error)} Manual controls still work.`);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function prepareVoice() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const prepared = await prepareAndroidWorkoutVoice(voiceRecognizer);
      setVoiceReady(true);
      setStatus(`Experimental voice ready: ${prepared.recognizerId}, ${prepared.outputEngine}.`);
    } catch (error) {
      setVoiceReady(false);
      setStatus(`Could not prepare voice: ${String(error)}`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function submitVoiceRequest() {
    if (!database || !workout || !voiceReady || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const generation = ++requestGenerationRef.current;
    setVoiceTranscript(null);
    setVoiceTiming(null);
    const startedAt = performance.now();
    try {
      setStatus('Listening for one workout request…');
      const heard = await listenForAndroidWorkoutRequest(voiceRecognizer);
      if (generation !== requestGenerationRef.current) return;
      setVoiceTranscript(heard.transcript || '(nothing heard)');
      if (!heard.transcript.trim()) {
        setStatus('No request heard. Workout controls are still available.');
        return;
      }
      const current = getCurrentSet(workout.state);
      const selectedReps = current && repsSelection?.setId === current.id
        ? repsSelection.value : current?.targetReps ?? 0;
      const result = await handleWorkoutRequest(workout.state, heard.transcript, selectedReps, {
        decide: requestWorkoutTurn,
        shouldContinue: () => generation === requestGenerationRef.current,
        onCueReady: setLiveCue,
        persist: async (event) => {
          const latest = await loadLatestChestWorkout(database) ?? workout;
          const next = await recordWorkoutEvent(database, latest, event, Date.now());
          if (next === latest) throw new Error('Workout state changed before the action could be saved.');
          setWorkout(next);
          return next.state;
        },
        speaker: androidFocusSpeaker,
      });
      setLiveCue(result.cue);
      setTurnTimingMs(null);
      setVoiceTiming({
        captureMs: heard.durationMs,
        decodeMs: heard.processingMs,
        coachingMs: result.requestMs,
        ttsStartMs: result.speech?.firstAudioMs ?? 0,
        ttsDurationMs: result.speech?.completedMs ?? 0,
        requestToSilenceMs: performance.now() - startedAt,
      });
      setStatus(result.accepted ? 'Voice request handled; cue complete.' : 'Action unavailable; cue complete.');
    } catch (error) {
      if (generation === requestGenerationRef.current) {
        setStatus(`Voice request failed: ${String(error)} Manual controls still work.`);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function stopForPainNow() {
    if (!database || !workout) return;
    requestGenerationRef.current += 1;
    setStatus('Stopping the set for pain…');
    void androidFocusSpeaker.stop().catch(() => {});
    try {
      const latest = await loadLatestChestWorkout(database) ?? workout;
      const next = await recordWorkoutEvent(database, latest, { type: 'PAIN_REPORTED', atMs: Date.now() }, Date.now());
      setWorkout(next);
      setLiveCue(deterministicCues.pain_stop);
      setTurnTimingMs(null);
      setStatus('Set stopped for pain. Speak with the on-site trainer.');
    } catch (error) {
      setStatus(`Could not save pain stop: ${String(error)}`);
    }
  }

  const state = workout?.state;
  const exerciseName = discoveryExercises.find((item) => item.id === state?.plan.exerciseId)?.name ?? 'Exercise';
  const planned = state ? getCurrentSet(state) : null;
  const actualReps = planned && repsSelection?.setId === planned.id
    ? repsSelection.value
    : planned?.targetReps ?? 0;
  const prediction = state ? getCadencePrediction(state) : null;
  const elapsed = state ? getSetElapsedSec(state, nowMs) : null;
  const remaining = state ? getRestRemainingSec(state, nowMs) : null;
  const cueId = state ? getDueCue(state, nowMs) ?? state.cueId : null;
  const enabled = Boolean(database && state && !busy);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>SPOTTERAI · LOCAL WORKOUT</Text>
        <Text style={styles.title}>{state?.plan.exerciseId === 'seated-pec-fly' ? 'Chest day' : 'Workout'}</Text>
        <Text style={styles.subtitle}>45 minutes · {exerciseName}</Text>
        <Link href={'/body-map' as Href} style={styles.mapLink}>Explore exercises on body map →</Link>
        <Link href={'/pec-fly-prototype' as Href} style={styles.storyboardLink}>See pec-fly movement →</Link>

        <View style={styles.localNotice}>
          <Text style={styles.localTitle}>Works offline</Text>
          <Text style={styles.localCopy}>Sets and timing stay on this phone. Manual controls work without live coaching.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>CURRENT PHASE</Text>
          <Text style={styles.phase}>{state ? phaseLabels[state.phase] : 'Loading'}</Text>
          <Text style={styles.detail}>{status}</Text>
          {state?.phase === 'active_set' && (
            <Text style={styles.timer}>Set time {secondsLabel(elapsed)}</Text>
          )}
          {state?.phase === 'resting' && (
            <Text style={styles.timer}>Rest left {secondsLabel(remaining)}</Text>
          )}
          {planned && state?.phase !== 'completed' && !state?.painReported && (
            <Text style={styles.detail}>
              Up next: set {state!.nextSetIndex + 1} of {state!.plan.sets.length} · {planned.setType} · {planned.targetReps} reps
            </Text>
          )}
          {prediction && (
            <Text style={styles.detail}>Estimated set time {secondsLabel(prediction.predictedDurationSec)} · based on your completed sets</Text>
          )}
        </View>

        {cueId && (
          <View style={styles.cueCard}>
            <Text style={styles.cardEyebrow}>COACHING CUE</Text>
            <Text style={styles.cueText}>{cueId === 'ready' && state?.plan.exerciseId !== 'seated-pec-fly'
              ? `Set up for ${exerciseName}. Start when you are ready.` : deterministicCues[cueId]}</Text>
          </View>
        )}

        {liveCue && (
          <View style={styles.cueCard}>
            <Text style={styles.cardEyebrow}>LATEST COACHING RESPONSE</Text>
            <Text style={styles.cueText}>{liveCue}</Text>
            {turnTimingMs !== null && <Text style={styles.detail}>Coaching response {Math.round(turnTimingMs)} ms · text path only</Text>}
          </View>
        )}

        {state && state.phase !== 'idle' && state.phase !== 'completed' && (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>ASK DURING YOUR WORKOUT</Text>
            <Text style={styles.detail}>This text path checks exercise and session context before a voice recognizer is selected. Requests are sent to the configured coaching service.</Text>
            <TextInput
              accessibilityLabel="Workout request"
              placeholder="Ask about your set or form"
              placeholderTextColor="#789487"
              value={requestText}
              onChangeText={setRequestText}
              style={styles.requestInput}
            />
            <ActionButton label="Ask coach" disabled={!enabled || !requestText.trim()} onPress={() => { void submitWorkoutRequest(); }} />
            {Platform.OS === 'android' && (
              <>
                <Text style={styles.detail}>Compare Android&apos;s default recognizer (may use a network) with offline SenseVoice plus VAD. The spoken cue uses the phone&apos;s system voice. Neither recognizer is the selected gym default.</Text>
                <ActionButton label={voiceRecognizer === 'android-default' ? '● Android default' : '○ Android default'} tone="secondary" disabled={!enabled || voiceRecognizer === 'android-default'} onPress={() => { setVoiceRecognizer('android-default'); setVoiceReady(false); }} />
                <ActionButton label={voiceRecognizer === 'sensevoice-small-int8' ? '● Offline SenseVoice + VAD' : '○ Offline SenseVoice + VAD'} tone="secondary" disabled={!enabled || voiceRecognizer === 'sensevoice-small-int8'} onPress={() => { setVoiceRecognizer('sensevoice-small-int8'); setVoiceReady(false); }} />
                <ActionButton label={voiceReady ? 'Voice prepared' : 'Prepare voice'} tone="secondary" disabled={!enabled || voiceReady} onPress={() => { void prepareVoice(); }} />
                <ActionButton label={busy ? 'Listening or speaking…' : 'Speak to coach'} disabled={!enabled || !voiceReady} onPress={() => { void submitVoiceRequest(); }} />
                {voiceTranscript && <Text style={styles.detail}>Heard: {voiceTranscript}</Text>}
                {voiceTiming && (
                  <Text style={styles.detail}>
                    Capture {Math.round(voiceTiming.captureMs)} ms · decode {Math.round(voiceTiming.decodeMs)} ms · coach {Math.round(voiceTiming.coachingMs)} ms · TTS onStart {Math.round(voiceTiming.ttsStartMs)} ms · TTS to focus release {Math.round(voiceTiming.ttsDurationMs)} ms · request to silence {Math.round(voiceTiming.requestToSilenceMs)} ms
                  </Text>
                )}
              </>
            )}
          </View>
        )}

        {state?.painReported && (
          <View style={styles.painCard}>
            <Text style={styles.painText}>Set stopped for pain. Speak with the on-site trainer before continuing.</Text>
          </View>
        )}

        <View style={styles.actions}>
          {state?.phase === 'idle' && (
            <ActionButton label={`Start ${exerciseName} workout`} disabled={!enabled} onPress={() => send({ type: 'START_BRIEFING', atMs: Date.now() })} />
          )}
          {state?.phase === 'briefing' && (
            <>
              <ActionButton label="Start set" disabled={!enabled} onPress={() => send({ type: 'START_SET', atMs: Date.now() })} />
              <ActionButton label="Finish workout" tone="secondary" disabled={!enabled} onPress={() => send({ type: 'FINISH_WORKOUT', atMs: Date.now() })} />
            </>
          )}
          {state?.phase === 'active_set' && (
            <>
              <View style={styles.repsRow}>
                <Text style={styles.repsLabel}>Reps completed</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove one rep" onPress={() => planned && setRepsSelection((previous) => ({
                  setId: planned.id,
                  value: Math.max(0, (previous?.setId === planned.id ? previous.value : planned.targetReps) - 1),
                }))} style={styles.repsControl}>
                  <Text style={styles.repsControlText}>−</Text>
                </Pressable>
                <Text style={styles.repsValue}>{actualReps}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Add one rep" onPress={() => planned && setRepsSelection((previous) => ({
                  setId: planned.id,
                  value: (previous?.setId === planned.id ? previous.value : planned.targetReps) + 1,
                }))} style={styles.repsControl}>
                  <Text style={styles.repsControlText}>+</Text>
                </Pressable>
              </View>
              <ActionButton label="Complete set" disabled={!enabled} onPress={() => send({ type: 'COMPLETE_SET', atMs: Date.now(), reps: actualReps })} />
              <ActionButton label="Form feels off" tone="secondary" disabled={!enabled} onPress={() => { void openFormCheck(); }} />
              <ActionButton label="Stop for pain" tone="danger" disabled={!database} onPress={() => { void stopForPainNow(); }} />
            </>
          )}
          {state?.phase === 'post_set_checkin' && !state.painReported && (
            <>
              {planned && <ActionButton label="Start rest" disabled={!enabled} onPress={() => send({ type: 'START_REST', atMs: Date.now() })} />}
              <ActionButton label="Form feels off" tone="secondary" disabled={!enabled} onPress={() => { void openFormCheck(); }} />
              <ActionButton label="Stop for pain" tone="danger" disabled={!database} onPress={() => { void stopForPainNow(); }} />
              <ActionButton label="Finish workout" tone="secondary" disabled={!enabled} onPress={() => send({ type: 'FINISH_WORKOUT', atMs: Date.now() })} />
            </>
          )}
          {state?.phase === 'post_set_checkin' && state.painReported && (
            <ActionButton label="Finish workout" disabled={!enabled} onPress={() => send({ type: 'FINISH_WORKOUT', atMs: Date.now() })} />
          )}
          {state?.phase === 'troubleshooting' && (
            <>
              <ActionButton label="Return to check-in" disabled={!enabled} onPress={() => send({ type: 'RESUME_CHECKIN' })} />
              <ActionButton label="Stop for pain" tone="danger" disabled={!database} onPress={() => { void stopForPainNow(); }} />
            </>
          )}
          {state?.phase === 'resting' && (
            <>
              <ActionButton
                label={remaining === 0 ? 'Resume next set' : 'Resume early'}
                disabled={!enabled}
                onPress={() => send({ type: remaining === 0 ? 'REST_COMPLETE' : 'SKIP_REST', atMs: Date.now() })}
              />
              <ActionButton label="Stop for pain" tone="danger" disabled={!database} onPress={() => { void stopForPainNow(); }} />
            </>
          )}
          {state?.phase === 'completed' && (
            <ActionButton
              label={`Start another ${exerciseName} workout`}
              disabled={!enabled}
              onPress={() => {
                setWorkout(createExerciseWorkout(`workout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, state.plan.exerciseId));
                setStatus('New local workout ready.');
              }}
            />
          )}
        </View>

        {state && state.setResults.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>SET LEDGER</Text>
            {state.setResults.map((result) => (
              <Text key={result.planSetId} style={styles.ledgerRow}>
                Set {result.setNumber} · {result.outcome === 'completed' ? `${result.reps} reps` : 'stopped for pain'} · {secondsLabel(result.durationSec)}
              </Text>
            ))}
          </View>
        )}

        {state && state.phase !== 'idle' && (
          <ActionButton label="Export event trail" tone="secondary" disabled={!enabled} onPress={exportTrail} />
        )}
        {__DEV__ && <Link href={'/speech-spike' as Href} style={styles.diagnosticLink}>Speech diagnostics</Link>}
        {(__DEV__ || process.env.EXPO_PUBLIC_SPOTTER_FIELD_TEST === '1') && (
          <Link href={'/speech-field-test' as Href} style={styles.diagnosticLink}>Speech field test</Link>
        )}

        {__DEV__ && <Link href={'/audio-focus-test' as Href} style={styles.testLink}>Music coexistence test</Link>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 24, paddingBottom: 64 },
  eyebrow: { color: '#42D392', fontSize: 11, fontWeight: '700', letterSpacing: 1.8 },
  title: { marginTop: 8, color: '#F4FFF9', fontSize: 42, fontWeight: '800' },
  subtitle: { marginTop: 2, color: '#A9BDB4', fontSize: 16 },
  mapLink: { marginTop: 16, color: '#8EF0B8', fontSize: 16, fontWeight: '700' },
  storyboardLink: { color: '#8EF0B8', fontSize: 16, marginTop: 10, marginBottom: 4 },
  localNotice: { marginTop: 20, padding: 14, borderRadius: 12, backgroundColor: '#153828' },
  localTitle: { color: '#8EF0B8', fontSize: 14, fontWeight: '700' },
  localCopy: { marginTop: 4, color: '#D1EADC', lineHeight: 20 },
  testLink: { marginTop: 22, color: '#8EF0B8', fontSize: 15 },
  card: { marginTop: 18, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: '#214535', backgroundColor: '#0D1C15' },
  cardEyebrow: { color: '#789487', fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  phase: { marginTop: 8, color: '#F4FFF9', fontSize: 25, fontWeight: '700' },
  detail: { marginTop: 9, color: '#BBD0C3', fontSize: 14, lineHeight: 20 },
  timer: { marginTop: 14, color: '#8EF0B8', fontSize: 23, fontWeight: '700' },
  cueCard: { marginTop: 14, padding: 18, borderRadius: 16, backgroundColor: '#173B2A' },
  cueText: { marginTop: 8, color: '#F4FFF9', fontSize: 17, lineHeight: 24 },
  requestInput: { marginVertical: 14, padding: 14, color: '#F4FFF9', borderWidth: 1, borderColor: '#406B50', borderRadius: 10, fontSize: 16 },
  painCard: { marginTop: 14, padding: 16, borderRadius: 12, backgroundColor: '#5E2424' },
  painText: { color: '#FFE1D9', fontSize: 15, fontWeight: '700', lineHeight: 22 },
  actions: { marginTop: 12 },
  repsRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  repsLabel: { color: '#D1EADC', fontSize: 14, flex: 1 },
  repsControl: { width: 42, height: 42, borderRadius: 9, backgroundColor: '#224433', alignItems: 'center', justifyContent: 'center' },
  repsControlText: { color: '#F4FFF9', fontSize: 23, fontWeight: '700' },
  repsValue: { minWidth: 38, color: '#F4FFF9', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  button: { marginTop: 10, padding: 15, minHeight: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  button_primary: { backgroundColor: '#42D392' },
  button_secondary: { backgroundColor: '#224433' },
  button_danger: { backgroundColor: '#8C3535' },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#07110D', fontSize: 15, fontWeight: '700' },
  buttonTextLight: { color: '#F4FFF9' },
  ledgerRow: { marginTop: 10, color: '#E0F2E7', fontSize: 15 },
  diagnosticLink: { marginTop: 24, color: '#A9BDB4', textAlign: 'center' },
});
