// Seams the VoiceCoach controller talks through (SPT-47). Browser implementations
// live next to this file; tests pass fakes. Nothing here touches `window`.
import type { CoachState, UserMemory } from '../../../src/brain/index.ts';

/** One listen: interim words, a speech-end moment, then exactly one `final` or `end`. */
export interface RecognizerHandlers {
  onInterim(text: string): void;
  /** The recognizer heard speech stop. `at` is a `now()` reading. */
  onSpeechEnd(at: number): void;
  onFinal(text: string, at: number): void;
  onError(code: string): void;
  /** Always fires last, after final/error, or when nothing was heard. */
  onEnd(): void;
}

export interface Recognizer {
  readonly available: boolean;
  start(handlers: RecognizerHandlers): void;
  /** Finish now and deliver whatever was heard. */
  stop(): void;
  /** Drop the listen; no final is delivered. */
  abort(): void;
}

export interface PlayResult {
  /** `now()` at the moment audio started (clip buffer started or synthesis `onstart`). */
  readonly firstAudioAt: number | null;
  readonly source: 'clip' | 'synth';
}

export interface AudioOut {
  /** True when a pre-rendered clip exists for exactly this text. */
  hasClip(text: string): boolean;
  /**
   * Plays one line, preferring the clip; resolves when it finishes or is stopped.
   * `onStart` fires synchronously at first audio so callers can time it precisely.
   */
  play(text: string, opts: { readonly dynamic: boolean; readonly onStart: (at: number) => void }): Promise<PlayResult>;
  stop(): void;
  /** Optional: start fetching natural audio for a line that has no clip, so it is ready in time. */
  prefetch?(text: string): void;
  /** Called from the tap gesture so autoplay policies allow later playback. */
  unlock(): void;
}

export interface SavedCoach {
  readonly state: CoachState;
  readonly memory: UserMemory;
}

export interface CoachStore {
  load(): Promise<SavedCoach | null>;
  save(value: SavedCoach): Promise<void>;
}

export interface LlmAnswer { readonly spokenCue: string }

export interface LlmClient {
  /** Resolves null on timeout, network failure, or an invalid reply. */
  ask(text: string, state: CoachState, memory: UserMemory, signal: AbortSignal): Promise<LlmAnswer | null>;
}

/** Earbud / headset play-pause, routed to the same handler as the on-screen tap. */
export interface MediaKeys {
  activate(onPress: () => void): void;
  deactivate(): void;
}

export interface Clock {
  now(): number;
  /** Wall clock for brain timestamps (ms since epoch). */
  wall(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}
