import { requireNativeModule } from 'expo-modules-core';

export interface SpeechModelLoad {
  readonly asrLoadMs: number;
  readonly ttsLoadMs: number;
}

export type SpeechRecognizerId = 'zipformer-small-en-int8' | 'sensevoice-small-int8' | 'android-on-device' | 'android-default';

export interface SpeechRecognizerLoad {
  readonly modelId: SpeechRecognizerId;
  readonly asrLoadMs: number;
  readonly vadLoadMs: number;
}

export interface SpeechRecognitionSample {
  readonly transcript: string;
  readonly captureMs: number;
  readonly decodeMs: number;
  readonly sampleCount: number;
  readonly speechMs?: number;
  readonly endpointDetected?: boolean;
}

export interface SpeechSynthesisSample {
  readonly generationMs: number;
  readonly firstChunkMs: number;
  readonly firstWriteMs: number;
  readonly playbackMs: number;
  readonly audioDurationMs: number;
  readonly clippedFraction: number;
  readonly longestClippedRunMs: number;
}

export interface CachedCueLoad {
  readonly generationMs: number;
  readonly audioDurationMs: number;
}

interface SpotterSpeechNativeModule {
  prepareModels(): Promise<SpeechModelLoad>;
  prepareRecognizer(modelId: SpeechRecognizerId): Promise<SpeechRecognizerLoad>;
  preparePlatformRecognizer(modelId: 'android-on-device' | 'android-default'): Promise<SpeechRecognizerLoad>;
  recordAndTranscribe(durationMs: number): Promise<SpeechRecognitionSample>;
  recordUntilSilence(): Promise<SpeechRecognitionSample>;
  recordWithPlatformRecognizer(modelId: 'android-on-device' | 'android-default'): Promise<SpeechRecognitionSample>;
  cancelRecognition(): Promise<void>;
  speak(text: string): Promise<SpeechSynthesisSample>;
  prepareCachedCue(text: string): Promise<CachedCueLoad>;
  playCachedCue(text: string): Promise<SpeechSynthesisSample>;
  releaseModels(): Promise<void>;
}

export default requireNativeModule<SpotterSpeechNativeModule>('SpotterSpeech');
