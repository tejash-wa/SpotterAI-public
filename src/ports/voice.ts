export interface SpeechToTextResult {
  readonly transcript: string;
  readonly durationMs: number;
  readonly processingMs: number;
}

export interface SpeechToTextPort {
  listenForCommand(timeoutMs: number): Promise<SpeechToTextResult>;
}

export interface TextToSpeechResult {
  readonly firstAudioMs: number;
  readonly completedMs: number;
  readonly cacheHit: boolean;
}

export interface TextToSpeechPort {
  speak(text: string): Promise<TextToSpeechResult>;
  stop(): Promise<void>;
}

