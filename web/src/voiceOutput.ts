export interface SpeechTiming {
  requestToFirstAudioMs: number | null;
  requestToSilenceMs: number;
  source: 'sarvam' | 'browser';
}

export class VoiceOutput {
  private audio: HTMLAudioElement | null = null;
  private abort: AbortController | null = null;
  private generation = 0;
  private finishPlayback: (() => void) | null = null;

  stop() {
    this.generation += 1;
    this.abort?.abort();
    this.abort = null;
    if (this.audio) { this.audio.pause(); this.audio.currentTime = 0; this.audio = null; }
    this.finishPlayback?.();
    this.finishPlayback = null;
    window.speechSynthesis?.cancel();
  }

  async speak(text: string, sarvamReady: boolean, languageCode: 'en-IN' | 'hi-IN' = 'en-IN'): Promise<SpeechTiming | null> {
    this.stop();
    const generation = this.generation;
    const started = performance.now();
    if (sarvamReady) {
      const controller = new AbortController();
      this.abort = controller;
      let url: string | null = null;
      try {
        const response = await fetch('/api/tts', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, languageCode }),
        });
        if (!response.ok) throw new Error('Speech service unavailable');
        const blob = await response.blob();
        if (generation !== this.generation || performance.now() - started > 4_000) return null;
        url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        this.audio = audio;
        await audio.play();
        const firstAudio = performance.now();
        await new Promise<void>((resolve) => {
          this.finishPlayback = resolve;
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
        });
        return generation === this.generation ? {
          requestToFirstAudioMs: firstAudio - started,
          requestToSilenceMs: performance.now() - started,
          source: 'sarvam',
        } : null;
      } catch {
        if (generation !== this.generation) return null;
      } finally {
        if (url) URL.revokeObjectURL(url);
        if (generation === this.generation) { this.audio = null; this.abort = null; this.finishPlayback = null; }
      }
    }
    if (!window.speechSynthesis) return null;
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = languageCode;
      let firstAudio: number | null = null;
      utterance.onstart = () => { firstAudio = performance.now() - started; };
      const finish = () => resolve(generation === this.generation ? {
        requestToFirstAudioMs: firstAudio,
        requestToSilenceMs: performance.now() - started,
        source: 'browser' as const,
      } : null);
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    });
  }
}

export function playTick(): void {
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.08, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.07);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.07);
  oscillator.onended = () => void context.close();
}
