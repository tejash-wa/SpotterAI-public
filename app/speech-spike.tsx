import { useState } from 'react';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Speech from '../modules/spotter-speech/src';

const cue = 'Set complete. Take a breath before your next set.';

export default function SpeechSpikeScreen() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('Prepare the models, then test one spoken command.');

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      const value = await action();
      setResult(JSON.stringify(value, null, 2));
    } catch (error) {
      setResult(String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={styles.back}>← Chest day</Link>
        <Text style={styles.title}>Speech diagnostics</Text>
        <Text style={styles.explanation}>
          This development-only screen records a four-second utterance locally and plays one local Kokoro cue.
          It does not upload audio or control music.
        </Text>
        <Pressable style={styles.button} disabled={busy} onPress={() => run(() => Speech.prepareModels())}>
          <Text style={styles.buttonText}>Prepare models</Text>
        </Pressable>
        <Pressable style={styles.button} disabled={busy} onPress={() => run(async () => {
          const permission = await requestRecordingPermissionsAsync();
          if (!permission.granted) throw new Error('Microphone permission was declined');
          return Speech.recordAndTranscribe(4000);
        })}>
          <Text style={styles.buttonText}>Record and transcribe 4 seconds</Text>
        </Pressable>
        <Pressable style={styles.button} disabled={busy} onPress={() => run(() => Speech.speak(cue))}>
          <Text style={styles.buttonText}>Speak local cue</Text>
        </Pressable>
        <Text style={styles.result}>{busy ? 'Working…' : result}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 24, gap: 16 },
  back: { color: '#8EF0B8', fontSize: 16 },
  title: { color: '#F4FFF9', fontSize: 32, fontWeight: '800' },
  explanation: { color: '#BBD0C3', fontSize: 16, lineHeight: 23 },
  button: { backgroundColor: '#42D392', padding: 16, borderRadius: 12 },
  buttonText: { color: '#07110D', fontSize: 16, fontWeight: '700' },
  result: { color: '#E0F2E7', fontSize: 15, lineHeight: 22, marginTop: 10 },
});
