import { requestRecordingPermissionsAsync } from 'expo-audio';

import type { SpeechToTextResult, TextToSpeechPort, TextToSpeechResult } from './voice';

export interface AndroidWorkoutVoicePreparation {
  readonly recognizerId: WorkoutRecognizerId;
  readonly outputEngine: string;
}

export type WorkoutRecognizerId = 'android-default' | 'sensevoice-small-int8';

export async function prepareAndroidWorkoutVoice(recognizerId: WorkoutRecognizerId): Promise<AndroidWorkoutVoicePreparation> {
  const permission = await requestRecordingPermissionsAsync();
  if (!permission.granted) throw new Error('Microphone permission is required for voice requests.');
  const [{ default: speech }, { default: focus }] = await Promise.all([
    import('../../modules/spotter-speech/src'),
    import('../../modules/spotter-audio-focus/src'),
  ]);
  if (recognizerId === 'android-default') await speech.preparePlatformRecognizer(recognizerId);
  else await speech.prepareRecognizer(recognizerId);
  const output = await focus.prepare();
  return { recognizerId, outputEngine: output.engine };
}

export async function listenForAndroidWorkoutRequest(recognizerId: WorkoutRecognizerId): Promise<SpeechToTextResult> {
  const { default: speech } = await import('../../modules/spotter-speech/src');
  const sample = recognizerId === 'android-default'
    ? await speech.recordWithPlatformRecognizer(recognizerId)
    : await speech.recordUntilSilence();
  return { transcript: sample.transcript, durationMs: sample.captureMs, processingMs: sample.decodeMs };
}

export async function stopListeningForAndroidWorkoutRequest(): Promise<void> {
  const { default: speech } = await import('../../modules/spotter-speech/src');
  await speech.cancelRecognition();
}

export const androidFocusSpeaker: TextToSpeechPort = {
  async speak(text: string): Promise<TextToSpeechResult> {
    const { default: focus } = await import('../../modules/spotter-audio-focus/src');
    const sample = await focus.playCue(text);
    if (!sample.focusAbandoned) throw new Error('Audio focus was not released after the cue.');
    return {
      // Android's onStart callback is a software event, not measured audible onset.
      firstAudioMs: sample.cueStartMs,
      completedMs: sample.cueStartMs + sample.cuePlaybackMs + sample.releaseAfterDoneMs,
      cacheHit: false,
    };
  },
  async stop(): Promise<void> {
    const { default: focus } = await import('../../modules/spotter-audio-focus/src');
    await focus.stopCue();
  },
};
