// Chrome Web Speech recognition with interim results (SPT-47).
// On Android Chrome this may run on-device; on desktop it needs the network.
import type { Recognizer, RecognizerHandlers } from './ports.ts';

interface Alternative { readonly transcript: string }
type ResultList = ArrayLike<ArrayLike<Alternative> & { readonly isFinal: boolean }>;
interface RecognitionEvent { readonly resultIndex: number; readonly results: ResultList }
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function createChromeRecognizer(lang = 'en-IN', now: () => number = () => performance.now()): Recognizer {
  const Constructor = recognitionConstructor();
  let active: Recognition | null = null;
  return {
    available: Constructor !== null,
    start(handlers: RecognizerHandlers) {
      if (!Constructor) { handlers.onError('unsupported'); handlers.onEnd(); return; }
      active?.abort();
      const recognition = new Constructor();
      active = recognition;
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      let delivered = false;
      let latest = '';
      recognition.onresult = (event) => {
        let interim = '';
        let final = '';
        for (let index = 0; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result?.[0]?.transcript ?? '';
          if (result?.isFinal) final += text; else interim += text;
        }
        latest = `${final}${interim}`.trim();
        // Act on the final result immediately; waiting for `onend` costs ~100–300 ms.
        if (final.trim() && !delivered) { delivered = true; handlers.onFinal(final.trim(), now()); }
        else if (!delivered) handlers.onInterim(latest);
      };
      recognition.onspeechend = () => handlers.onSpeechEnd(now());
      recognition.onerror = (event) => handlers.onError(event.error);
      recognition.onend = () => {
        if (active === recognition) active = null;
        // `stop()` before a final result: deliver the interim words rather than drop them.
        if (!delivered && latest) { delivered = true; handlers.onFinal(latest, now()); }
        handlers.onEnd();
      };
      recognition.start();
    },
    stop() { active?.stop(); },
    abort() {
      const recognition = active;
      active = null;
      if (!recognition) return;
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      recognition.abort();
    },
  };
}
