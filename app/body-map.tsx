import { useEffect, useRef, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { SQLiteDatabase } from 'expo-sqlite';

import { BodyMap, type BodySide } from '../src/components/BodyMap';
import {
  concernForExercise,
  labelFeltRegion,
  sameFeltRegion,
  toggleFeltRegion,
  type BodyLateralSide,
  type FeltRegion,
} from '../src/domain/bodyRegionConcern';
import {
  discoveryExercises,
  exerciseOptionsForMuscle,
  muscleIds,
  muscleNames,
  type ExerciseOption,
  type MuscleId,
} from '../src/domain/exerciseDiscovery';
import { beginFormCheck, newFormConcern, receiveFormCue, resolveFormConcern, retryFormConcern, stopFormConcernForPain, withFeltRegions, withFormConcernWords } from '../src/domain/formConcernLoop';
import { interpretFormConcernWords, mergeFeltRegions } from '../src/domain/formConcernInput';
import { summarizeFormCheckAttempts, type FormCheckAttemptSummary } from '../src/domain/formCheckHistory';
import { formCheckSetContext, relevantCueOutcomes } from '../src/domain/formCheckMemory';
import { requestFormCoach } from '../src/ports/formCoach';
import { androidFocusSpeaker } from '../src/ports/androidWorkoutVoice';
import { androidFormConcernVoice, captureFormConcernWords, type FormConcernVoicePhase } from '../src/ports/formConcernVoice';
import { appendFormCheckEvent, loadFormConcernDraft, loadParkedFormConcernDrafts, readRecentFormCheckEventsForExercise, saveFormConcernDraft, switchFormConcernDraft, type FormConcernDraft } from '../src/db/formConcernStore';
import { loadLatestChestWorkout, recordWorkoutEvent } from '../src/db/chestWorkoutStore';
import { openWorkoutDatabase } from '../src/db/workoutStore';

type Mode = 'discover' | 'concern';
type VoiceState = 'idle' | FormConcernVoicePhase | 'review' | 'error';

const currentExercise = discoveryExercises[0]!; // The unsaved default workout is seated pec fly.

function newConcernId(): string {
  return `form-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const regionChoices: Record<BodySide, readonly { muscle: MuscleId; side: BodyLateralSide }[]> = {
  front: [
    { muscle: 'chest', side: 'center' },
    { muscle: 'shoulders', side: 'left' }, { muscle: 'shoulders', side: 'right' },
    { muscle: 'biceps', side: 'left' }, { muscle: 'biceps', side: 'right' },
    { muscle: 'quads', side: 'left' }, { muscle: 'quads', side: 'right' },
    { muscle: 'calves', side: 'left' }, { muscle: 'calves', side: 'right' },
  ],
  back: [
    { muscle: 'shoulders', side: 'left' }, { muscle: 'shoulders', side: 'right' },
    { muscle: 'lats', side: 'center' },
    { muscle: 'lower_back', side: 'center' },
    { muscle: 'triceps', side: 'left' }, { muscle: 'triceps', side: 'right' },
    { muscle: 'glutes', side: 'center' },
    { muscle: 'hamstrings', side: 'left' }, { muscle: 'hamstrings', side: 'right' },
    { muscle: 'calves', side: 'left' }, { muscle: 'calves', side: 'right' },
  ],
};

export default function BodyMapScreen() {
  const router = useRouter();
  const { formExerciseId, formConcernId } = useLocalSearchParams<{ formExerciseId?: string; formConcernId?: string }>();
  const [side, setSide] = useState<BodySide>('front');
  const [mode, setMode] = useState<Mode>('discover');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleId | null>(null);
  const [selectedExercise, setSelectedExercise] = useState<ExerciseOption | null>(null);
  const [discoveryExercise, setDiscoveryExercise] = useState<ExerciseOption | null>(null);
  const [loop, setLoop] = useState(() => newFormConcern(newConcernId()));
  const [coachStatus, setCoachStatus] = useState('');
  const [coachBusy, setCoachBusy] = useState(false);
  const coachBusyRef = useRef(false);
  const coachGenerationRef = useRef(0);
  const [draftDatabase, setDraftDatabase] = useState<SQLiteDatabase | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [recentAttempts, setRecentAttempts] = useState<readonly FormCheckAttemptSummary[]>([]);
  const [parkedDrafts, setParkedDrafts] = useState<readonly FormConcernDraft[]>([]);
  const [setNumber, setSetNumber] = useState<number | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceTiming, setVoiceTiming] = useState<{ captureMs: number; processingMs: number } | null>(null);
  const [typedReport, setTypedReport] = useState('');
  const voiceGenerationRef = useRef(0);
  const voiceRef = useRef(androidFormConcernVoice());
  const revisionRef = useRef(0);
  const historyQueueRef = useRef<Promise<void>>(Promise.resolve());
  const exercise = selectedExercise ?? currentExercise;
  const currentConcern = concernForExercise({ id: exercise.id, name: exercise.name, target: exercise.primaryMuscle });
  const feltRegions = loop.feltRegions;

  async function historyBase(concernId: string, exerciseId: string) {
    if (!draftDatabase) throw new Error('Local form-check history is not ready.');
    const workout = await loadLatestChestWorkout(draftDatabase);
    const context = workout
      ? formCheckSetContext(workout.state, workout.sessionId, exerciseId)
      : { sessionId: null, setNumber: null };
    return {
      concernId, exerciseId,
      ...context,
      origin: context.sessionId !== null && context.setNumber !== null ? 'performed_set' as const : 'exploratory' as const,
    };
  }

  function enqueueHistory(write: () => Promise<void>): Promise<void> {
    const pending = historyQueueRef.current.catch(() => {}).then(write);
    historyQueueRef.current = pending;
    return pending;
  }

  useEffect(() => {
    let mounted = true;
    openWorkoutDatabase().then(async (db) => {
      const [savedDraft, workout] = await Promise.all([loadFormConcernDraft(db), loadLatestChestWorkout(db)]);
      if (!mounted) return;
      let draft = savedDraft;
      const activeExerciseId = workout?.state.phase !== 'completed' ? workout?.state.plan.exerciseId : null;
      const activeContext = workout && activeExerciseId
        ? formCheckSetContext(workout.state, workout.sessionId, activeExerciseId)
        : { setNumber: null };
      setSetNumber(activeContext.setNumber);
      if (formExerciseId && activeExerciseId === formExerciseId &&
          (draft?.exerciseId !== formExerciseId || (formConcernId && draft.loop.id !== formConcernId))) {
        draft = { exerciseId: formExerciseId, loop: newFormConcern(formConcernId ?? newConcernId()) };
        await switchFormConcernDraft(db, savedDraft, draft);
      }
      const parked = await loadParkedFormConcernDrafts(db);
      if (!mounted) return;
      setParkedDrafts(parked);
      if (draft && draft.exerciseId === formExerciseId) {
        setSelectedExercise(discoveryExercises.find((item) => item.id === draft.exerciseId) ?? null);
        setLoop(draft.loop.stage === 'checking' ? { ...draft.loop, stage: 'selecting' } : draft.loop);
        setTypedReport(draft.loop.userWords);
        setMode('concern');
      } else if (draft && draft.loop.feltRegions.length && draft.loop.stage !== 'resolved') {
        setSelectedExercise(discoveryExercises.find((item) => item.id === draft.exerciseId) ?? null);
        setLoop(draft.loop.stage === 'checking' ? { ...draft.loop, stage: 'selecting' } : draft.loop);
        setTypedReport(draft.loop.userWords);
        setMode('concern');
      } else if (workout && workout.state.phase !== 'completed') {
        setSelectedExercise(discoveryExercises.find((item) => item.id === workout.state.plan.exerciseId) ?? null);
        if (workout.state.formConcern) setMode('concern');
      } else if (draft) {
        setSelectedExercise(discoveryExercises.find((item) => item.id === draft.exerciseId) ?? null);
        setLoop(draft.loop);
        setTypedReport(draft.loop.userWords);
      }
      setDraftDatabase(db);
      setDraftLoaded(true);
    }).catch((error: unknown) => setCoachStatus(`Could not restore form check: ${String(error)}`));
    return () => { mounted = false; };
  }, [formConcernId, formExerciseId]);

  useEffect(() => {
    if (!draftLoaded || !draftDatabase) return;
    const revision = Date.now() * 1000 + ++revisionRef.current;
    void saveFormConcernDraft(draftDatabase, { exerciseId: selectedExercise?.id ?? null, loop }, revision)
      .catch((error: unknown) => setCoachStatus(`Could not save form check: ${String(error)}`));
  }, [draftLoaded, draftDatabase, selectedExercise, loop]);

  useEffect(() => {
    if (!draftDatabase) return;
    let mounted = true;
    readRecentFormCheckEventsForExercise(draftDatabase, exercise.id).then((events) => {
      if (mounted) setRecentAttempts(summarizeFormCheckAttempts(events).slice(-3).reverse());
    }).catch((error: unknown) => {
      if (mounted) setCoachStatus(`Could not read form-check history: ${String(error)}`);
    });
    return () => { mounted = false; };
  }, [draftDatabase, exercise.id, historyRevision]);

  function chooseExercise(option: ExerciseOption) {
    setDiscoveryExercise(option);
    router.push({ pathname: '/exercise-lesson', params: { exerciseId: option.id } });
  }

  async function resumeParkedDraft(draft: FormConcernDraft) {
    if (!draftDatabase || coachBusyRef.current) return;
    coachBusyRef.current = true;
    setCoachBusy(true);
    setDraftLoaded(false);
    try {
      await switchFormConcernDraft(draftDatabase, { exerciseId: selectedExercise?.id ?? null, loop }, draft);
      setSelectedExercise(discoveryExercises.find((item) => item.id === draft.exerciseId) ?? null);
      setLoop(draft.loop.stage === 'checking' ? { ...draft.loop, stage: 'selecting' } : draft.loop);
      setTypedReport(draft.loop.userWords);
      setParkedDrafts(await loadParkedFormConcernDrafts(draftDatabase));
      setMode('concern');
      router.setParams({ formExerciseId: undefined, formConcernId: undefined });
      setCoachStatus('Earlier form check restored.');
    } catch (error) {
      setCoachStatus(`Could not restore form check: ${String(error)}`);
    } finally {
      setDraftLoaded(true);
      coachBusyRef.current = false;
      setCoachBusy(false);
    }
  }

  async function askCoach(feedback: 'first_try' | 'still_off') {
    if (coachBusyRef.current) return;
    const checking = beginFormCheck(loop);
    if (checking === loop) return;
    coachBusyRef.current = true;
    const generation = ++coachGenerationRef.current;
    setCoachBusy(true);
    setLoop(checking);
    setCoachStatus('Asking for one form check…');
    let feedbackSaved = false;
    try {
      if (!draftDatabase) throw new Error('Local form-check history is not ready.');
      const base = await historyBase(loop.id, exercise.id);
      if (feedback === 'still_off' && loop.stage === 'trying' && loop.suggestion) {
        await enqueueHistory(() => appendFormCheckEvent(draftDatabase, {
          ...base, kind: 'feedback', attemptNumber: loop.attempts, outcome: 'still_off', atMs: Date.now(),
        }));
        feedbackSaved = true;
        setHistoryRevision((value) => value + 1);
      }
      if (generation !== coachGenerationRef.current) return;
      const history = summarizeFormCheckAttempts(await readRecentFormCheckEventsForExercise(draftDatabase, exercise.id));
      if (generation !== coachGenerationRef.current) return;
      const memoryContext = { equipment: exercise.equipment, setupId: null };
      const result = await requestFormCoach({
        exerciseId: exercise.id, exerciseName: exercise.name, target: exercise.primaryMuscle,
        feltRegions: [...loop.feltRegions], previousCue: loop.suggestion?.spokenCue ?? null,
        userWords: loop.userWords || undefined,
        previousActionId: loop.suggestion?.actionId ?? null, feedback,
        priorOutcomes: relevantCueOutcomes(history, exercise.id, loop.feltRegions, loop.id, memoryContext),
      });
      if (generation !== coachGenerationRef.current) return;
      await enqueueHistory(() => appendFormCheckEvent(draftDatabase, {
        ...base, kind: 'cue_presented', attemptNumber: loop.attempts + 1,
        sourceId: result.response.sourceId, actionId: result.response.actionId ?? null,
        contentVersion: result.response.sourceId, modelId: result.modelId,
        spokenCue: result.response.spokenCue, mentalCue: result.response.mentalCue,
        context: memoryContext, atMs: Date.now(),
      }));
      setHistoryRevision((value) => value + 1);
      if (generation !== coachGenerationRef.current) return;
      setLoop(receiveFormCue(checking, result.response));
      setCoachStatus(result.fallbackReason
        ? 'Live coach unreachable; local cue shown. Try it on a light controlled repetition, then report whether it helped.'
        : 'Cue ready. Try it on a light controlled repetition, then report whether it helped.');
      try {
        const { default: focus } = await import('../modules/spotter-audio-focus/src');
        await focus.prepare();
        await androidFocusSpeaker.speak(result.response.spokenCue);
      } catch (speechError) {
        setCoachStatus(`Cue is on screen; speech unavailable: ${String(speechError)}`);
      }
    } catch (error) {
      if (generation !== coachGenerationRef.current) return;
      setLoop(feedbackSaved ? retryFormConcern(loop) : loop);
      setCoachStatus(`Coach unavailable: ${String(error)}. Your selected regions are still here.`);
    } finally {
      coachBusyRef.current = false;
      setCoachBusy(false);
    }
  }

  async function stopForPain(userWords = loop.userWords) {
    coachGenerationRef.current += 1;
    setLoop(stopFormConcernForPain(withFormConcernWords(loop, userWords)));
    setCoachStatus('Stop the set and consult the on-site trainer.');
    void androidFocusSpeaker.stop().catch(() => {});
    if (!draftDatabase) return;
    let formHistoryBase: Awaited<ReturnType<typeof historyBase>> | null = null;
    if (loop.feltRegions.length) {
      try {
        // Capture the active set before PAIN_REPORTED moves the workout into its
        // terminal pain state. The feedback must retain the cue's original set.
        formHistoryBase = await historyBase(loop.id, exercise.id);
      } catch (error) {
        setCoachStatus(`Stop the set and consult the on-site trainer. Form-check context could not be read: ${String(error)}`);
      }
    }
    try {
      const workout = await loadLatestChestWorkout(draftDatabase);
      if (workout && workout.state.phase !== 'completed') {
        await recordWorkoutEvent(draftDatabase, workout, { type: 'PAIN_REPORTED', atMs: Date.now() }, Date.now());
      }
      setCoachStatus('Stop the set and consult the on-site trainer. The current saved workout was marked for pain if it was active.');
    } catch (error) {
      setCoachStatus(`Stop the set and consult the on-site trainer. Could not save pain stop: ${String(error)}`);
    }
    if (formHistoryBase) {
      try {
        await enqueueHistory(() => appendFormCheckEvent(draftDatabase, {
          ...formHistoryBase, kind: 'feedback', attemptNumber: loop.attempts, outcome: 'pain', atMs: Date.now(),
        }));
        setHistoryRevision((value) => value + 1);
      } catch (error) {
        setCoachStatus(`Stop the set and consult the on-site trainer. Form-check history could not be saved: ${String(error)}`);
      }
    }
  }

  async function finishConcern(outcome: 'felt_right' | 'dismissed') {
    if (coachBusyRef.current) return;
    if (outcome === 'felt_right' && loop.stage !== 'trying') return;
    if (loop.stage === 'resolved') {
      setLoop(newFormConcern(newConcernId()));
      setTypedReport('');
      setCoachStatus('');
      return;
    }
    if (!loop.feltRegions.length && loop.attempts === 0) {
      setLoop(newFormConcern(newConcernId()));
      setTypedReport('');
      return;
    }
    if (!draftDatabase) {
      setCoachStatus('Could not save the form-check outcome; the concern remains open.');
      return;
    }
    coachBusyRef.current = true;
    setCoachBusy(true);
    try {
      const base = await historyBase(loop.id, exercise.id);
      await enqueueHistory(() => appendFormCheckEvent(draftDatabase, {
        ...base, kind: 'feedback', attemptNumber: loop.attempts, outcome, atMs: Date.now(),
      }));
      setHistoryRevision((value) => value + 1);
      setLoop(outcome === 'felt_right' ? resolveFormConcern(loop) : newFormConcern(newConcernId()));
      if (outcome === 'dismissed') setTypedReport('');
      setCoachStatus(outcome === 'felt_right' ? 'Saved: that adjustment helped.' : 'Saved: check ended without resolution.');
    } catch (error) {
      setCoachStatus(`Could not save the form-check outcome: ${String(error)}`);
    } finally {
      coachBusyRef.current = false;
      setCoachBusy(false);
    }
  }

  function chooseMuscle(muscle: MuscleId, lateralSide: BodyLateralSide = 'center') {
    if (coachBusyRef.current) return;
    if (mode === 'discover') {
      setSelectedMuscle(muscle);
      setDiscoveryExercise(null);
      setCoachStatus('');
      return;
    }
    if (!draftDatabase || loop.stage === 'stopped_for_pain') {
      setCoachStatus('Local form-check history is unavailable or the set was stopped for pain.');
      return;
    }
    const nextRegions = toggleFeltRegion(loop.feltRegions, { muscle, side: lateralSide, view: side });
    setLoop(withFeltRegions(loop, nextRegions));
    void enqueueHistory(async () => {
      const base = await historyBase(loop.id, exercise.id);
      if (loop.stage === 'trying' && loop.suggestion) {
        await appendFormCheckEvent(draftDatabase, {
          ...base, kind: 'feedback', attemptNumber: loop.attempts, outcome: 'report_changed', atMs: Date.now(),
        });
      }
      await appendFormCheckEvent(draftDatabase, {
        ...base, kind: 'reported', target: exercise.primaryMuscle, feltRegions: [...nextRegions], atMs: Date.now(),
      });
      setHistoryRevision((value) => value + 1);
    }).catch((error: unknown) => setCoachStatus(`Could not save form-check report: ${String(error)}`));
  }

  function saveReportedRegions(nextRegions: readonly FeltRegion[]): void {
    if (!draftDatabase || !nextRegions.length) return;
    void enqueueHistory(async () => {
      const base = await historyBase(loop.id, exercise.id);
      if (loop.stage === 'trying' && loop.suggestion) {
        await appendFormCheckEvent(draftDatabase, {
          ...base, kind: 'feedback', attemptNumber: loop.attempts, outcome: 'report_changed', atMs: Date.now(),
        });
      }
      await appendFormCheckEvent(draftDatabase, {
        ...base, kind: 'reported', target: exercise.primaryMuscle, feltRegions: [...nextRegions], atMs: Date.now(),
      });
      setHistoryRevision((value) => value + 1);
    }).catch((error: unknown) => setCoachStatus(`Could not save form-check report: ${String(error)}`));
  }

  function applyWords(words: string): void {
    const interpreted = interpretFormConcernWords(words);
    setTypedReport(interpreted.words);
    if (interpreted.kind === 'pain') {
      setVoiceState('review');
      void stopForPain(interpreted.words);
      return;
    }
    const nextRegions = mergeFeltRegions(loop.feltRegions, interpreted.regions);
    setLoop(withFormConcernWords(withFeltRegions(loop, nextRegions), interpreted.words));
    saveReportedRegions(nextRegions);
    const lastRegion = interpreted.regions.at(-1);
    if (lastRegion) setSide(lastRegion.view);
    setMode('concern');
    setVoiceState('review');
    setCoachStatus(interpreted.needsReview
      ? 'Review what was understood below. Tap regions to correct them before asking the coach.'
      : 'Voice report added. Review or correct the selected regions before asking the coach.');
  }

  async function captureVoiceReport(): Promise<void> {
    if (voiceState === 'preparing' || voiceState === 'listening' || voiceState === 'interpreting') return;
    const generation = ++voiceGenerationRef.current;
    setVoiceTiming(null);
    try {
      const heard = await captureFormConcernWords(voiceRef.current, setVoiceState);
      if (generation !== voiceGenerationRef.current) return;
      setVoiceTiming({ captureMs: heard.durationMs, processingMs: heard.processingMs });
      if (!heard.transcript.trim()) {
        setVoiceState('error');
        setCoachStatus('Nothing was heard. Your selected regions and workout are still here; tap retry or type the report.');
        return;
      }
      applyWords(heard.transcript);
    } catch (error) {
      if (generation !== voiceGenerationRef.current) return;
      setVoiceState('error');
      setCoachStatus(`Voice report failed: ${String(error)} Your selected regions and workout are still here.`);
    }
  }

  async function cancelVoiceReport(): Promise<void> {
    voiceGenerationRef.current += 1;
    setVoiceState('idle');
    setCoachStatus('Listening cancelled. Your report and workout are unchanged.');
    try { await voiceRef.current.cancel(); } catch { /* The generation guard still ignores a late result. */ }
  }

  const selected = mode === 'discover' ? selectedMuscle : null;
  const options = selectedMuscle ? exerciseOptionsForMuscle(selectedMuscle) : [];

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={styles.back}>‹ Workout</Link>
        <Text style={styles.eyebrow}>SPOTTERAI · BODY MAP</Text>
        <Text style={styles.title}>Point to what you mean</Text>
        <Text style={styles.subtitle}>Tap a highlighted region or use the named buttons below the figure.</Text>

        <View style={styles.row}>
          <Tab label="Explore exercises" active={mode === 'discover'} onPress={() => setMode('discover')} />
          <Tab label="Form feels off" active={mode === 'concern'} onPress={() => setMode('concern')} />
        </View>
        <View style={styles.row}>
          <Tab label="Front" active={side === 'front'} onPress={() => setSide('front')} />
          <Tab label="Back" active={side === 'back'} onPress={() => setSide('back')} />
        </View>
        {parkedDrafts.length > 0 && (
          <View style={styles.selection}>
            <Text style={styles.caption}>Earlier form checks saved on this phone</Text>
            {parkedDrafts.map((draft) => (
              <Pressable key={`${draft.exerciseId}:${draft.loop.id}`} accessibilityRole="button" disabled={coachBusy}
                onPress={() => { void resumeParkedDraft(draft); }} style={styles.reset}>
                <Text style={styles.resetText}>Resume {discoveryExercises.find((item) => item.id === draft.exerciseId)?.name ?? draft.exerciseId} check</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.mapCard}>
          <Text style={styles.mapHint}>
            {mode === 'discover'
              ? 'Choose a muscle to see exercise options.'
              : `${currentConcern.exerciseName} targets ${muscleNames[currentConcern.target].toLowerCase()}. Tap where you felt the work; choose more than one if needed.`}
          </Text>
          <BodyMap side={side} selected={selected} selectedRegions={mode === 'concern' ? feltRegions : []} onSelect={chooseMuscle} />
          <View style={styles.chips}>
            {mode === 'discover' ? muscleIds.map((muscle) => (
              <Pressable
                key={muscle}
                accessibilityRole="button"
                accessibilityLabel={`Select ${muscleNames[muscle]}`}
                onPress={() => chooseMuscle(muscle)}
                style={[styles.chip, selected === muscle && styles.chipSelected]}
              >
                <Text style={styles.chipText}>{muscleNames[muscle]}</Text>
              </Pressable>
            )) : regionChoices[side].map(({ muscle, side: lateralSide }) => {
              const region: FeltRegion = { muscle, side: lateralSide, view: side };
              const active = feltRegions.some((item) => sameFeltRegion(item, region));
              return (
                <Pressable
                  key={`${muscle}-${lateralSide}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Felt work in ${labelFeltRegion(region)}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => chooseMuscle(muscle, lateralSide)}
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{labelFeltRegion(region)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {mode === 'discover' && selectedMuscle && (
          <View style={styles.results} accessibilityLiveRegion="polite">
            <Text style={styles.sectionEyebrow}>{muscleNames[selectedMuscle].toUpperCase()}</Text>
            <Text style={styles.sectionTitle}>Exercise options</Text>
            <Text style={styles.caption}>Equipment listed here is an option, not a claim that it is free at your gym.</Text>
            {options.map((option) => (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={`${option.name}, requires ${option.equipment}`}
                onPress={() => chooseExercise(option)}
                style={[styles.exercise, discoveryExercise?.id === option.id && styles.exerciseSelected]}
              >
                <Text style={styles.exerciseName}>{option.name}</Text>
                <Text style={styles.exerciseMeta}>
                  {option.equipment}
                  {option.inCurrentRoutine ? ' · In your current routine' : option.savedGymMachine ? ' · Saved gym machine' : ''}
                </Text>
              </Pressable>
            ))}
            {discoveryExercise && (
              <View style={styles.selection}>
                <Text style={styles.selectionTitle}>{discoveryExercise.name}</Text>
                <Text style={styles.caption}>Primary area: {muscleNames[discoveryExercise.primaryMuscle]}. Requires {discoveryExercise.equipment.toLowerCase()}.</Text>
                <Text style={styles.caption}>This selection is for browsing. Starting its prepared session from the lesson is the explicit workout change.</Text>
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/exercise-lesson', params: { exerciseId: discoveryExercise.id } })} style={styles.reset}>
                  <Text style={styles.resetText}>Open {discoveryExercise.name} lesson</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {mode === 'concern' && (
          <View style={styles.results} accessibilityLiveRegion="polite">
            <Text style={styles.sectionEyebrow}>YOUR REPORT</Text>
            <Text style={styles.sectionTitle}>{currentConcern.exerciseName} · target {muscleNames[currentConcern.target]}</Text>
            {setNumber !== null && <Text style={styles.caption}>Linked to set {setNumber} of this saved workout.</Text>}
            <Text style={styles.exerciseName}>Felt work: {feltRegions.length ? feltRegions.map(labelFeltRegion).join(' · ') : 'Choose one or more regions above'}</Text>
            {Platform.OS === 'android' && (
              <View style={styles.voiceCard}>
                <Text style={styles.selectionTitle}>Tell the coach where it feels off</Text>
                <Text style={styles.caption}>Tap the microphone and speak naturally. Your words add to regions you already tapped.</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Record form report"
                  disabled={voiceState === 'preparing' || voiceState === 'listening' || voiceState === 'interpreting'}
                  onPress={() => { void captureVoiceReport(); }} style={styles.reset}>
                  <Text style={styles.resetText}>{voiceState === 'error' ? 'Retry voice report' : '🎙 Record voice report'}</Text>
                </Pressable>
                {(voiceState === 'preparing' || voiceState === 'listening' || voiceState === 'interpreting') && (
                  <>
                    <Text style={styles.voiceStatus}>{voiceState === 'preparing' ? 'Preparing microphone…' : voiceState === 'listening' ? 'Listening…' : 'Understanding report…'}</Text>
                    <Pressable accessibilityRole="button" onPress={() => { void cancelVoiceReport(); }} style={styles.cancelButton}>
                      <Text style={styles.resetText}>Cancel listening</Text>
                    </Pressable>
                  </>
                )}
                {voiceTiming && <Text style={styles.caption}>Capture {Math.round(voiceTiming.captureMs)} ms · interpretation {Math.round(voiceTiming.processingMs)} ms</Text>}
                <TextInput accessibilityLabel="Typed form report" multiline maxLength={300}
                  placeholder="Type where you feel it or ask a form question"
                  placeholderTextColor="#789487" value={typedReport}
                  onChangeText={setTypedReport} style={styles.reportInput} />
                <Pressable accessibilityRole="button" disabled={!typedReport.trim()}
                  onPress={() => applyWords(typedReport)} style={styles.reset}>
                  <Text style={styles.resetText}>Apply typed report</Text>
                </Pressable>
              </View>
            )}
            {!!loop.userWords && <Text style={styles.caption}>Your words: “{loop.userWords}”</Text>}
            <Text style={styles.caption}>These are reported sensations, not an identified cause. Coaching checks are experimental until reviewed.</Text>
            <Text style={styles.safety}>If you feel pain or unsafe discomfort, stop the set and consult the on-site trainer.</Text>
            <Pressable accessibilityRole="button" onPress={() => { void stopForPain(); }} style={styles.painButton}>
              <Text style={styles.resetText}>Stop for pain</Text>
            </Pressable>
            {loop.stage === 'selecting' && feltRegions.length > 0 && (
              <Pressable accessibilityRole="button" disabled={coachBusy} onPress={() => { void askCoach(loop.attempts ? 'still_off' : 'first_try'); }} style={styles.reset}>
                <Text style={styles.resetText}>{loop.attempts ? 'Ask for another check' : 'Ask coach what to check'}</Text>
              </Pressable>
            )}
            {loop.stage === 'trying' && loop.suggestion && (
              <View>
                <Text style={styles.selectionTitle}>Try one adjustment, then check again</Text>
                {loop.suggestion.possibleChecks.map((check, index) => <Text key={`${index}-${check}`} style={styles.caption}>Possible check {index + 1}: {check}</Text>)}
                <Text style={styles.exerciseName}>Cue: {loop.suggestion.spokenCue}</Text>
                {loop.suggestion.mentalCue && <Text style={styles.caption}>Picture it: {loop.suggestion.mentalCue}</Text>}
                  <View>
                    <Pressable accessibilityRole="button" disabled={coachBusy} onPress={() => { void askCoach('still_off'); }} style={styles.reset}>
                      <Text style={styles.resetText}>Still feels off — try another check</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={coachBusy} onPress={() => { void finishConcern('felt_right'); }} style={styles.reset}>
                      <Text style={styles.resetText}>Feels right now — close concern</Text>
                    </Pressable>
                  </View>
              </View>
            )}
            {loop.stage === 'resolved' && <Text style={styles.selectionTitle}>Concern closed after your confirmation.</Text>}
            {!!coachStatus && <Text style={styles.caption}>{coachStatus}</Text>}
            {recentAttempts.length > 0 && (
              <View style={styles.selection}>
                <Text style={styles.selectionTitle}>Recent tries for {exercise.name}</Text>
                {recentAttempts.map((attempt) => (
                  <View key={`${attempt.concernId}-${attempt.attemptNumber}`} style={styles.historyItem}>
                    <Text style={styles.exerciseName}>{attempt.spokenCue}</Text>
                    <Text style={styles.caption}>
                      {attempt.feltRegions.length ? `Felt in ${attempt.feltRegions.map(labelFeltRegion).join(', ')} · ` : ''}
                      {attempt.outcome === 'felt_right' ? 'You reported it felt right'
                        : attempt.outcome === 'still_off' ? 'You reported it still felt off'
                          : attempt.outcome === 'awaiting_feedback' ? 'Awaiting your feedback'
                            : attempt.outcome === 'pain' ? 'Stopped for pain'
                              : attempt.outcome === 'report_changed' ? 'You changed the felt-area report'
                                : 'Ended without resolution'}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            <Pressable accessibilityRole="button" disabled={coachBusy} onPress={() => { void finishConcern('dismissed'); }} style={styles.reset}>
              <Text style={styles.resetText}>{loop.attempts && loop.stage !== 'resolved' ? 'End check without resolution' : 'Clear felt regions'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 22, paddingBottom: 64 },
  back: { color: '#8EF0B8', fontSize: 16, marginBottom: 20 },
  eyebrow: { color: '#42D392', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#F4FFF9', fontSize: 32, fontWeight: '800', marginTop: 7 },
  subtitle: { color: '#BBD0C3', fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 16 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  tab: { flex: 1, borderColor: '#315642', borderWidth: 1, borderRadius: 10, padding: 11, alignItems: 'center' },
  tabActive: { backgroundColor: '#1E5037', borderColor: '#42D392' },
  tabText: { color: '#BBD0C3', fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: '#F4FFF9' },
  mapCard: { alignItems: 'center', backgroundColor: '#0D1C15', borderColor: '#214535', borderWidth: 1, borderRadius: 18, marginTop: 16, padding: 12 },
  mapHint: { color: '#D1EADC', fontSize: 14, lineHeight: 20, alignSelf: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: '#315642', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  chipSelected: { borderColor: '#64E3A2', backgroundColor: '#1E5037' },
  chipText: { color: '#E0F2E7', fontSize: 12, fontWeight: '600' },
  results: { marginTop: 16, padding: 17, borderRadius: 16, backgroundColor: '#123020' },
  sectionEyebrow: { color: '#8EF0B8', fontSize: 11, fontWeight: '700', letterSpacing: 1.3 },
  sectionTitle: { color: '#F4FFF9', fontSize: 23, fontWeight: '800', marginTop: 5 },
  caption: { color: '#BBD0C3', fontSize: 13, lineHeight: 19, marginTop: 7 },
  exercise: { marginTop: 10, padding: 13, borderColor: '#315642', borderWidth: 1, borderRadius: 11 },
  exerciseSelected: { borderColor: '#64E3A2', backgroundColor: '#1E5037' },
  exerciseName: { color: '#F4FFF9', fontSize: 16, fontWeight: '700' },
  exerciseMeta: { color: '#A9BDB4', fontSize: 13, marginTop: 4 },
  selection: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#315642' },
  selectionTitle: { color: '#8EF0B8', fontSize: 18, fontWeight: '700' },
  historyItem: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#315642' },
  safety: { color: '#FFD2BE', fontSize: 13, lineHeight: 20, marginTop: 12 },
  reset: { marginTop: 14, padding: 12, borderRadius: 10, backgroundColor: '#24533A', alignItems: 'center' },
  painButton: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#78352F', alignItems: 'center' },
  resetText: { color: '#F4FFF9', fontWeight: '700' },
  voiceCard: { marginTop: 14, padding: 13, borderWidth: 1, borderColor: '#315642', borderRadius: 12 },
  voiceStatus: { color: '#8EF0B8', fontSize: 14, fontWeight: '700', marginTop: 10 },
  cancelButton: { marginTop: 10, padding: 11, borderRadius: 10, backgroundColor: '#5D4530', alignItems: 'center' },
  reportInput: { minHeight: 76, marginTop: 12, borderWidth: 1, borderColor: '#315642', borderRadius: 10, padding: 11, color: '#F4FFF9', textAlignVertical: 'top' },
});
