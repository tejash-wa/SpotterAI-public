import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Focus from '../modules/spotter-audio-focus/src';
import {
  openAudioFocusDatabase, readAudioFocusTrials, saveAudioFocusTrial, setAudioFocusObservation,
  type AudioFocusTrial, type MusicPlayer,
} from '../src/db/audioFocusTestStore';

const cue = 'Set complete. Take a breath before your next set.';
const players: { id: MusicPlayer; label: string }[] = [
  { id: 'spotify', label: 'Spotify' },
  { id: 'youtube-music', label: 'YouTube Music' },
  { id: 'apple-music', label: 'Apple Music' },
];

export default function AudioFocusTestScreen() {
  const [database, setDatabase] = useState<SQLiteDatabase | null>(null);
  const [trials, setTrials] = useState<AudioFocusTrial[]>([]);
  const [player, setPlayer] = useState<MusicPlayer>('spotify');
  const [setupNote, setSetupNote] = useState('');
  const [prepared, setPrepared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('Start music in the selected player, then return here.');

  useEffect(() => {
    let mounted = true;
    openAudioFocusDatabase().then(async (db) => {
      const saved = await readAudioFocusTrials(db);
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

  async function playCue() {
    if (!database || !prepared) throw new Error('Prepare the system voice and local storage first.');
    const trial: AudioFocusTrial = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      recordedAt: new Date().toISOString(), player, setupNote, engine: null,
      focusRequestMs: null, cueStartMs: null, cuePlaybackMs: null, releaseAfterDoneMs: null,
      focusGranted: null, focusAbandoned: null, ducked: null, restored: null, error: null,
    };
    try {
      const sample = await Focus.playCue(cue);
      trial.engine = sample.engine;
      trial.focusRequestMs = sample.focusRequestMs;
      trial.cueStartMs = sample.cueStartMs;
      trial.cuePlaybackMs = sample.cuePlaybackMs;
      trial.releaseAfterDoneMs = sample.releaseAfterDoneMs;
      trial.focusGranted = sample.focusGranted;
      trial.focusAbandoned = sample.focusAbandoned;
    } catch (error) { trial.error = String(error); }
    await saveAudioFocusTrial(database, trial);
    setTrials((previous) => [...previous, trial]);
    setResult(trial.error ?? `Cue completed · focus granted ${trial.focusGranted} · focus abandoned ${trial.focusAbandoned} · start ${trial.cueStartMs?.toFixed(0)} ms · release ${trial.releaseAfterDoneMs?.toFixed(0)} ms. Record what you heard below.`);
  }

  async function observe(observation: 'ducked' | 'restored', value: boolean) {
    const trial = trials.at(-1);
    if (!database || !trial) return;
    await setAudioFocusObservation(database, trial.id, observation, value);
    setTrials((previous) => previous.map((item) => item.id === trial.id ? { ...item, [observation]: value } : item));
  }

  async function exportResults() {
    await Share.share({
      title: 'SpotterAI audio focus test',
      message: JSON.stringify({
        format: 'spotterai-spt4-audio-focus-v1',
        exportedAt: new Date().toISOString(),
        buildSha: process.env.EXPO_PUBLIC_SPOTTER_BUILD_SHA ?? 'development',
        device: { platform: Platform.OS, osVersion: Platform.Version },
        cue, trials,
      }, null, 2),
    });
  }

  const latest = trials.at(-1);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={styles.back}>← Chest day</Link>
        <Text style={styles.title}>Music coexistence test</Text>
        <Text style={styles.body}>
          Start music in another app, return here, and play the short cue. Listen for music lowering during speech and returning after it. This test uses the phone&apos;s system voice to check Android audio focus; it does not evaluate the final coaching voice.
        </Text>
        <Text style={styles.label}>Music player</Text>
        {players.map((option) => (
          <Pressable key={option.id} disabled={busy} style={[styles.choice, player === option.id && styles.selected]} onPress={() => setPlayer(option.id)}>
            <Text style={styles.choiceText}>{player === option.id ? '● ' : '○ '}{option.label}</Text>
          </Pressable>
        ))}
        <TextInput
          accessibilityLabel="Music test setup note"
          placeholder="Optional: headphones, volume, song, network"
          placeholderTextColor="#88A091"
          value={setupNote}
          onChangeText={setSetupNote}
          style={styles.input}
        />
        <Pressable style={styles.button} disabled={busy} onPress={() => run(async () => {
          const loaded = await Focus.prepare();
          setPrepared(true);
          setResult(`System voice ready · ${loaded.engine} · load ${loaded.loadMs.toFixed(0)} ms`);
        })}>
          <Text style={styles.buttonText}>Prepare system voice</Text>
        </Pressable>
        <Pressable style={styles.button} disabled={busy || !prepared || !database} onPress={() => run(playCue)}>
          <Text style={styles.buttonText}>{busy ? 'Playing cue…' : 'Play cue with temporary music ducking'}</Text>
        </Pressable>
        <Pressable style={styles.choice} disabled={!busy} onPress={() => { void Focus.stopCue(); }}>
          <Text style={styles.choiceText}>Stop cue and release focus</Text>
        </Pressable>
        <Text style={styles.body}>{result}</Text>
        {latest && <>
          <Text style={styles.label}>For the latest cue, what did you hear?</Text>
          <Text style={styles.body}>Music lowered during the cue: {answer(latest.ducked)}</Text>
          <Pressable style={styles.choice} onPress={() => run(() => observe('ducked', true))}><Text style={styles.choiceText}>Yes, music lowered</Text></Pressable>
          <Pressable style={styles.choice} onPress={() => run(() => observe('ducked', false))}><Text style={styles.choiceText}>No, music did not lower</Text></Pressable>
          <Text style={styles.body}>Music returned after the cue: {answer(latest.restored)}</Text>
          <Pressable style={styles.choice} onPress={() => run(() => observe('restored', true))}><Text style={styles.choiceText}>Yes, music returned</Text></Pressable>
          <Pressable style={styles.choice} onPress={() => run(() => observe('restored', false))}><Text style={styles.choiceText}>No, music did not return</Text></Pressable>
        </>}
        <Pressable style={styles.choice} disabled={busy || trials.length === 0} onPress={() => run(exportResults)}>
          <Text style={styles.choiceText}>Share saved results ({trials.length})</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function answer(value: boolean | null): string {
  return value === null ? 'not recorded' : value ? 'yes' : 'no';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 24, paddingBottom: 64, gap: 14 },
  back: { color: '#8EF0B8', fontSize: 16 },
  title: { color: '#F4FFF9', fontSize: 30, fontWeight: '800' },
  body: { color: '#D1EADC', fontSize: 15, lineHeight: 22 },
  label: { color: '#8EF0B8', fontSize: 16, fontWeight: '700', marginTop: 8 },
  button: { backgroundColor: '#42D392', padding: 16, borderRadius: 12 },
  buttonText: { color: '#07110D', fontSize: 16, fontWeight: '700' },
  choice: { backgroundColor: '#1B3B2B', padding: 13, borderRadius: 10 },
  selected: { borderColor: '#8EF0B8', borderWidth: 2 },
  choiceText: { color: '#E0F2E7', fontSize: 16 },
  input: { color: '#F4FFF9', borderColor: '#406B50', borderWidth: 1, borderRadius: 10, padding: 13, fontSize: 15 },
});
