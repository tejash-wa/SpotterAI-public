import { useEffect, useState } from 'react';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { Link } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Speech, { type SpeechRecognizerId } from '../modules/spotter-speech/src';
import { clearSpeechTrials, openSpeechFieldTestDatabase, readSpeechTrials, saveSpeechTrial, type SpeechTrial } from '../src/db/speechFieldTestStore';
import { fieldTestConditions, fieldTestPrompts, isTrialCorrect, summarizeTrials, type FieldTestCondition } from '../src/speech/fieldTest';

const cue = 'Set complete. Take a breath before your next set.';
const recognizers: { id: SpeechRecognizerId; label: string }[] = [
  { id: 'zipformer-small-en-int8', label: 'Zipformer small (baseline)' },
  { id: 'sensevoice-small-int8', label: 'SenseVoice small int8' },
  { id: 'android-on-device', label: 'Android on-device service' },
  { id: 'android-default', label: 'Android default speech service (may use network)' },
];
const modelIds = { sttCandidates: recognizers.map(({ id }) => id), tts: 'kokoro-en-v0_19-int8' };

export default function SpeechFieldTestScreen() {
  const [database, setDatabase] = useState<SQLiteDatabase | null>(null);
  const [trials, setTrials] = useState<SpeechTrial[]>([]);
  const [condition, setCondition] = useState<FieldTestCondition>('quiet');
  const [setupNote, setSetupNote] = useState('');
  const [promptIndex, setPromptIndex] = useState(0);
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelId, setModelId] = useState<SpeechRecognizerId>('sensevoice-small-int8');
  const [offlineCaptureMode, setOfflineCaptureMode] = useState<'vad' | 'fixed4s'>('vad');
  const platformRecognizer = modelId === 'android-on-device' || modelId === 'android-default';
  const captureMode = platformRecognizer ? 'system' : offlineCaptureMode;
  const [preparedModelId, setPreparedModelId] = useState<SpeechRecognizerId | null>(null);
  const [cachedCueReady, setCachedCueReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('Prepare models before recording.');

  useEffect(() => {
    let mounted = true;
    openSpeechFieldTestDatabase().then(async (db) => {
      const saved = await readSpeechTrials(db);
      if (mounted) { setDatabase(db); setTrials(saved); }
    }).catch((error: unknown) => { if (mounted) setResult(`Local storage error: ${String(error)}`); });
    return () => { mounted = false; };
  }, []);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch (error) { setResult(String(error)); }
    finally { setBusy(false); }
  }

  async function capture(expectedOverride?: string, advancePrompt = true) {
    if (!database || preparedModelId !== modelId) throw new Error('Prepare the selected recognizer and local storage first.');
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) throw new Error('Microphone permission was declined.');
    const expected = expectedOverride ?? fieldTestPrompts[promptIndex] ?? fieldTestPrompts[0];
    const trial: SpeechTrial = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      recordedAt: new Date().toISOString(), condition, setupNote, expected, modelId, captureMode, transcript: '',
      captureMs: null, decodeMs: null, speechMs: null, endpointDetected: null, error: null,
    };
    try {
      const sample = captureMode === 'system' ? await Speech.recordWithPlatformRecognizer(modelId as 'android-on-device' | 'android-default')
        : captureMode === 'vad' ? await Speech.recordUntilSilence() : await Speech.recordAndTranscribe(4000);
      trial.transcript = sample.transcript;
      trial.captureMs = sample.captureMs;
      trial.decodeMs = sample.decodeMs;
      trial.speechMs = sample.speechMs ?? null;
      trial.endpointDetected = sample.endpointDetected ?? null;
    } catch (error) { trial.error = String(error); }
    await saveSpeechTrial(database, trial);
    setTrials((previous) => [...previous, trial]);
    if (advancePrompt) setPromptIndex((previous) => (previous + 1) % fieldTestPrompts.length);
    setResult(trial.error ?? `Heard: ${trial.transcript || '(nothing)'}\n${isTrialCorrect(expected, trial.transcript) ? 'Exact command match' : 'Mismatch'} · capture ${trial.captureMs?.toFixed(0)} ms · decode ${trial.decodeMs?.toFixed(0)} ms`);
  }

  async function exportResults() {
    const payload = {
      format: 'spotterai-spt2-field-test-v3', exportedAt: new Date().toISOString(),
      buildSha: process.env.EXPO_PUBLIC_SPOTTER_BUILD_SHA ?? 'development',
      device: { platform: Platform.OS, osVersion: Platform.Version },
      modelIds, fixedCaptureDurationMs: 4000, vadNoSpeechTimeoutMs: 2500, vadMaxCaptureMs: 8000,
      notes: 'Conditions and ambient sound level must be recorded separately. Audio is not saved.',
      trials,
    };
    await Share.share({ title: 'SpotterAI speech field test', message: JSON.stringify(payload, null, 2) });
  }

  function confirmClear() {
    if (!database || trials.length === 0 || busy) return;
    Alert.alert('Clear saved speech trials?', 'Share your results first. This removes only speech field-test trials from this phone.', [
      { text: 'Keep trials', style: 'cancel' },
      { text: 'Clear trials', style: 'destructive', onPress: () => { void run(async () => {
        await clearSpeechTrials(database);
        setTrials([]);
        setResult('Saved speech trials cleared.');
      }); } },
    ]);
  }

  const current = fieldTestPrompts[promptIndex];
  const selected = trials.filter((trial) => trial.condition === condition && trial.modelId === modelId && trial.captureMode === captureMode);
  const summary = summarizeTrials(selected);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={styles.back}>← Chest day</Link>
        <Text style={styles.title}>Speech field test</Text>
        <Text style={styles.explanation}>
          {captureMode === 'system' ? 'Android controls the recording endpoint. The default service may use a network.' : captureMode === 'vad' ? 'Recording ends after speech or a timeout.' : 'Recording lasts four seconds.'} Speak the shown phrase or a new phrase of your own; for “no command,” stay silent.
          Results stay on this phone until you share them. SpotterAI does not save raw audio. Android&apos;s default service may send speech to its provider.
        </Text>
        <Text style={styles.label}>Recognizer</Text>
        {recognizers.map((candidate) => (
          <Pressable key={candidate.id} disabled={busy} style={[styles.choice, candidate.id === modelId && styles.selected]} onPress={() => setModelId(candidate.id)}>
            <Text style={styles.choiceText}>{candidate.id === modelId ? '● ' : '○ '}{candidate.label}</Text>
          </Pressable>
        ))}
        <Pressable style={styles.button} disabled={busy} onPress={() => run(async () => {
          if (platformRecognizer) {
            const permission = await requestRecordingPermissionsAsync();
            if (!permission.granted) throw new Error('Microphone permission was declined.');
          }
          const value = platformRecognizer ? await Speech.preparePlatformRecognizer(modelId as 'android-on-device' | 'android-default') : await Speech.prepareRecognizer(modelId);
          setPreparedModelId(modelId);
          setResult(platformRecognizer ? `${modelId} recognizer available.`
            : `${value.modelId} ready · ASR load ${value.asrLoadMs.toFixed(0)} ms · VAD load ${value.vadLoadMs.toFixed(0)} ms`);
        })}><Text style={styles.buttonText}>Prepare selected recognizer</Text></Pressable>
        {!platformRecognizer && <>
          <Text style={styles.label}>Capture method</Text>
          <Pressable style={[styles.choice, captureMode === 'vad' && styles.selected]} disabled={busy} onPress={() => setOfflineCaptureMode('vad')}>
            <Text style={styles.choiceText}>{captureMode === 'vad' ? '● ' : '○ '}End after speech (Silero VAD)</Text>
          </Pressable>
          <Pressable style={[styles.choice, captureMode === 'fixed4s' && styles.selected]} disabled={busy} onPress={() => setOfflineCaptureMode('fixed4s')}>
            <Text style={styles.choiceText}>{captureMode === 'fixed4s' ? '● ' : '○ '}Fixed four-second baseline</Text>
          </Pressable>
        </>}
        <Text style={styles.label}>Test condition</Text>
        {fieldTestConditions.map((choice) => (
          <Pressable key={choice} disabled={busy} style={[styles.choice, choice === condition && styles.selected]} onPress={() => setCondition(choice)}>
            <Text style={styles.choiceText}>{choice === condition ? '● ' : '○ '}{choice}</Text>
          </Pressable>
        ))}
        <TextInput
          accessibilityLabel="Test setup note"
          placeholder="Optional: location, speaker distance, sound meter reading, headset"
          placeholderTextColor="#88A091"
          value={setupNote}
          onChangeText={setSetupNote}
          style={styles.input}
        />
        <Text style={styles.label}>Phrase {promptIndex + 1} of {fieldTestPrompts.length}</Text>
        <Text style={styles.phrase}>{current === 'no command' ? 'NO COMMAND — stay silent' : `“${current}”`}</Text>
        <Pressable style={styles.button} disabled={busy || preparedModelId !== modelId || !database} onPress={() => run(() => capture())}>
          <Text style={styles.buttonText}>{busy ? 'Recording or processing…' : 'Record this trial'}</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy || preparedModelId !== modelId || !database} onPress={() => run(() => capture('no command', false))}>
          <Text style={styles.choiceText}>{captureMode === 'fixed4s' ? 'Record silent window (4 seconds)' : 'Record no-command window'}</Text>
        </Pressable>
        <TextInput
          accessibilityLabel="Your own spoken phrase"
          placeholder="Your own phrase, written before recording"
          placeholderTextColor="#88A091"
          value={customPrompt}
          onChangeText={setCustomPrompt}
          style={styles.input}
        />
        <Pressable style={styles.choice} disabled={busy || preparedModelId !== modelId || !database || !customPrompt.trim()} onPress={() => run(() => capture(customPrompt.trim(), false))}>
          <Text style={styles.choiceText}>Record your own phrase</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy} onPress={() => setPromptIndex((previous) => (previous + 1) % fieldTestPrompts.length)}>
          <Text style={styles.choiceText}>Skip to next phrase</Text>
        </Pressable>
        <Text style={styles.result}>{result}</Text>
        <Text style={styles.label}>{modelId} · {captureMode} · {condition}: {summary.correct}/{summary.completed} exact matches · {summary.falseActivations} false activations · {summary.attempted} attempts</Text>
        <Pressable style={styles.choice} disabled={busy || trials.length === 0} onPress={() => run(exportResults)}>
          <Text style={styles.choiceText}>Share saved results ({trials.length})</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy || trials.length === 0} onPress={confirmClear}>
          <Text style={styles.choiceText}>Clear saved trials after sharing</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy} onPress={() => run(async () => {
          await Speech.prepareModels();
          setResult(JSON.stringify(await Speech.speak(cue), null, 2));
        })}>
          <Text style={styles.choiceText}>Play local Kokoro cue</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy} onPress={() => run(async () => {
          await Speech.prepareModels();
          const prepared = await Speech.prepareCachedCue(cue);
          setCachedCueReady(true);
          setResult(`Cached cue ready · generated in ${prepared.generationMs.toFixed(0)} ms · audio ${prepared.audioDurationMs.toFixed(0)} ms`);
        })}>
          <Text style={styles.choiceText}>Prepare fixed cue before workout</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={busy || !cachedCueReady} onPress={() => run(async () => {
          const firstWrites: number[] = [];
          for (let i = 0; i < 5; i++) {
            const playback = await Speech.playCachedCue(cue);
            firstWrites.push(playback.firstWriteMs);
          }
          setResult(`Cached cue, five plays · first AudioTrack write: ${firstWrites.map((value) => value.toFixed(0)).join(', ')} ms · p95 ${Math.max(...firstWrites).toFixed(0)} ms`);
        })}>
          <Text style={styles.choiceText}>Measure cached cue (5 plays)</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 24, paddingBottom: 64, gap: 14 },
  back: { color: '#8EF0B8', fontSize: 16 },
  title: { color: '#F4FFF9', fontSize: 32, fontWeight: '800' },
  explanation: { color: '#BBD0C3', fontSize: 16, lineHeight: 23 },
  label: { color: '#8EF0B8', fontSize: 16, fontWeight: '700', marginTop: 8 },
  phrase: { color: '#F4FFF9', fontSize: 24, fontWeight: '700', marginVertical: 10 },
  button: { backgroundColor: '#42D392', padding: 16, borderRadius: 12 },
  buttonText: { color: '#07110D', fontSize: 16, fontWeight: '700' },
  choice: { backgroundColor: '#1B3B2B', padding: 13, borderRadius: 10 },
  selected: { borderColor: '#8EF0B8', borderWidth: 2 },
  choiceText: { color: '#E0F2E7', fontSize: 16 },
  input: { color: '#F4FFF9', borderColor: '#406B50', borderWidth: 1, borderRadius: 10, padding: 13, fontSize: 15 },
  result: { color: '#E0F2E7', fontSize: 15, lineHeight: 22, marginTop: 10 },
});
