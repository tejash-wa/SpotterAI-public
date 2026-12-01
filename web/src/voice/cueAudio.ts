// Pre-rendered cue playback (SPT-47).
//
// `npm run cues:render` writes /cues/<sha1>.mp3 plus /cues/manifest.json mapping exact
// text → file. At start-up the coach's fixed lines are fetched and decoded; an exercise's
// lines are warmed when it is opened (`prefetch`), and any other clip loads on demand.
// A decoded cue starts with one `AudioBufferSourceNode.start()` call. Lines without a clip
// use the server's natural voice, then speechSynthesis as a last resort.
import type { AudioOut, PlayResult } from './ports.ts';

export interface CueManifest {
  readonly version: 1;
  readonly voice: string;
  readonly clips: Readonly<Record<string, string>>;
}

export interface CueAudioOptions {
  readonly baseUrl?: string;
  readonly lang?: string;
  readonly now?: () => number;
}

export class CueAudio implements AudioOut {
  private context: AudioContext | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly pending = new Map<string, Promise<AudioBuffer | null>>();
  private manifest: CueManifest | null = null;
  private current: AudioBufferSourceNode | null = null;
  private finish: (() => void) | null = null;
  private readonly baseUrl: string;
  private readonly lang: string;
  private readonly now: () => number;

  constructor(options: CueAudioOptions = {}) {
    this.baseUrl = options.baseUrl ?? '/cues/';
    this.lang = options.lang ?? 'en-IN';
    this.now = options.now ?? (() => performance.now());
  }

  /** Fetches the manifest and decodes the warm set (default: every clip). Safe before any gesture. */
  async preload(warm?: readonly string[]): Promise<{ voice: string | null; clips: number; failed: number }> {
    try {
      const response = await fetch(`${this.baseUrl}manifest.json`, { cache: 'no-cache' });
      if (!response.ok) return { voice: null, clips: 0, failed: 0 };
      this.manifest = await response.json() as CueManifest;
    } catch { return { voice: null, clips: 0, failed: 0 }; }
    const context = this.ensureContext();
    let failed = 0;
    const wanted = warm ? new Set(warm.map((text) => text.trim())) : null;
    const entries = Object.entries(this.manifest.clips).filter(([text]) => !wanted || wanted.has(text));
    await Promise.all(entries.map(async ([text, file]) => {
      try {
        const bytes = await (await fetch(`${this.baseUrl}${file}`)).arrayBuffer();
        this.buffers.set(text, await context.decodeAudioData(bytes));
      } catch { failed += 1; }
    }));
    return { voice: this.manifest.voice, clips: Object.keys(this.manifest.clips).length, failed };
  }

  /** Fetches and decodes one pre-rendered clip on demand. */
  private loadClip(text: string): Promise<AudioBuffer | null> {
    const key = text.trim();
    const file = this.manifest?.clips[key];
    if (!file) return Promise.resolve(null);
    const existing = this.pending.get(key);
    if (existing) return existing;
    const task = (async () => {
      try {
        const bytes = await (await fetch(`${this.baseUrl}${file}`)).arrayBuffer();
        const decoded = await this.ensureContext().decodeAudioData(bytes);
        this.buffers.set(key, decoded);
        return decoded;
      } catch { return null; } finally { this.pending.delete(key); }
    })();
    this.pending.set(key, task);
    return task;
  }

  get voice(): string | null { return this.manifest?.voice ?? null; }
  get outputLatencyMs(): number | null {
    const context = this.context;
    if (!context) return null;
    return ((context.baseLatency ?? 0) + (context.outputLatency ?? 0)) * 1000;
  }

  hasClip(text: string): boolean { const key = text.trim(); return this.buffers.has(key) || Boolean(this.manifest?.clips[key]); }

  unlock(): void {
    const context = this.ensureContext();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
  }

  stop(): void {
    const source = this.current;
    this.current = null;
    if (source) { source.onended = null; try { source.stop(); } catch { /* already stopped */ } }
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.finish?.();
    this.finish = null;
  }

  /** Fetches the same natural voice from the server for a line without a clip (numbers, LLM replies). */
  prefetch(text: string): void {
    const key = text.trim();
    if (this.buffers.has(key)) return;
    void (this.manifest?.clips[key] ? this.loadClip(key) : this.serverVoice(key));
  }

  private serverVoice(text: string): Promise<AudioBuffer | null> {
    const key = text.trim();
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key)!);
    const existing = this.pending.get(key);
    if (existing) return existing;
    const task = (async () => {
      try {
        const reply = await fetch('/api/tts', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: key, languageCode: 'en-IN' }), signal: AbortSignal.timeout(3_000),
        });
        if (!reply.ok) return null;
        const decoded = await this.ensureContext().decodeAudioData(await reply.arrayBuffer());
        this.buffers.set(key, decoded);
        return decoded;
      } catch { return null; } finally { this.pending.delete(key); }
    })();
    this.pending.set(key, task);
    return task;
  }

  async play(text: string, opts: { readonly dynamic: boolean; readonly onStart: (at: number) => void }): Promise<PlayResult> {
    this.stop();
    const key = text.trim();
    const buffer = this.buffers.get(key)
      ?? (typeof fetch === 'undefined' ? null : (this.manifest?.clips[key] ? await this.loadClip(key) : null) ?? await this.serverVoice(key));
    if (buffer && this.context) return this.playBuffer(this.context, buffer, opts.onStart);
    return this.synthesize(text, opts.onStart);
  }

  private ensureContext(): AudioContext {
    this.context ??= new AudioContext({ latencyHint: 'interactive' });
    return this.context;
  }

  private playBuffer(context: AudioContext, buffer: AudioBuffer, onStart: (at: number) => void): Promise<PlayResult> {
    return new Promise((resolve) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      this.current = source;
      let firstAudioAt: number | null = null;
      const done = () => {
        if (this.current === source) this.current = null;
        this.finish = null;
        resolve({ firstAudioAt, source: 'clip' });
      };
      this.finish = done;
      source.onended = done;
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
      source.start();
      firstAudioAt = this.now();
      onStart(firstAudioAt);
    });
  }

  private synthesize(text: string, onStart: (at: number) => void): Promise<PlayResult> {
    if (typeof speechSynthesis === 'undefined') return Promise.resolve({ firstAudioAt: null, source: 'synth' });
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = this.lang;
      let firstAudioAt: number | null = null;
      const done = () => { this.finish = null; resolve({ firstAudioAt, source: 'synth' }); };
      this.finish = done;
      utterance.onstart = () => { firstAudioAt = this.now(); onStart(firstAudioAt); };
      utterance.onend = done;
      utterance.onerror = done;
      speechSynthesis.speak(utterance);
    });
  }
}
