// Wires VoiceCoach to the real browser: Chrome recognition, pre-rendered clips,
// IndexedDB, the `/api/coach` fallback and earbud keys.
import { brainLines, type AreaId, type Decide } from '../../../src/brain/index.ts';
import { createChromeRecognizer } from './chromeRecognizer.ts';
import { createCoachClient } from './coachClient.ts';
import { CueAudio } from './cueAudio.ts';
import { createIdbStore } from './idbStore.ts';
import { createMediaKeys } from './mediaSession.ts';
import type { Clock } from './ports.ts';
import { VoiceCoach } from './VoiceCoach.ts';

export const browserClock: Clock = {
  now: () => performance.now(),
  wall: () => Date.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

export interface BrowserVoiceCoach {
  readonly coach: VoiceCoach;
  readonly audio: CueAudio;
  /** Resolves when saved memory is restored and every clip is decoded. */
  readonly ready: Promise<{ voice: string | null; clips: number; failed: number }>;
}

export function createBrowserVoiceCoach(options: { decide?: Decide; defaultArea?: AreaId; cuesBaseUrl?: string } = {}): BrowserVoiceCoach {
  const audio = new CueAudio(options.cuesBaseUrl ? { baseUrl: options.cuesBaseUrl } : {});
  const coach = new VoiceCoach({
    recognizer: createChromeRecognizer('en-IN'),
    audio,
    store: createIdbStore(),
    llm: createCoachClient(),
    mediaKeys: createMediaKeys(),
    clock: browserClock,
    listenAfterQuestion: true,
    ...(options.decide ? { decide: options.decide } : {}),
    ...(options.defaultArea ? { defaultArea: options.defaultArea } : {}),
  });
  // Warm only the coach's fixed lines at start; exercise lines are warmed when opened.
  const ready = Promise.all([coach.init(), audio.preload(Object.values(brainLines))]).then(([, clips]) => clips);
  return { coach, audio, ready };
}
