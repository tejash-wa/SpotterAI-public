/** Browser SpeechRecognition: the default, key-free speech input. One tap, one utterance. */
interface RecognitionResultEvent { readonly results: ArrayLike<ArrayLike<{ readonly transcript: string }>> }
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionConstructor = new () => Recognition;

export interface BrowserListenSession {
  /** Resolves with the heard words ('' when nothing was heard), or null when cancelled. */
  readonly result: Promise<string | null>;
  stop(): void;
  cancel(): void;
}

function recognitionConstructor(): RecognitionConstructor | null {
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function browserSpeechAvailable(): boolean {
  return recognitionConstructor() !== null;
}

/** Must be called from a tap. Errors other than "no speech" reject so the UI can say why. */
export function listenOnce(lang = 'en-IN'): BrowserListenSession {
  const Constructor = recognitionConstructor();
  if (!Constructor) throw new Error('Speech recognition is unavailable in this browser.');
  const recognition = new Constructor();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;
  let heard = '';
  let cancelled = false;
  let failure: string | null = null;
  const result = new Promise<string | null>((resolve, reject) => {
    recognition.onresult = (event) => {
      heard = Array.from(event.results).map((alternatives) => alternatives[0]?.transcript ?? '').join(' ').trim();
    };
    recognition.onerror = (event) => { if (event.error !== 'no-speech' && event.error !== 'aborted') failure = event.error; };
    recognition.onend = () => {
      if (cancelled) resolve(null);
      else if (failure) reject(new Error(failure));
      else resolve(heard);
    };
  });
  recognition.start();
  return {
    result,
    stop: () => recognition.stop(),
    cancel: () => { cancelled = true; recognition.abort(); },
  };
}
