// VoiceCoach (SPT-47): tap → listen → deterministic brain → pre-rendered voice.
//
// The controller owns the turn loop and nothing else. Speech input, audio output,
// storage, the LLM fallback, earbud keys and time all come in through `ports.ts`,
// so the same loop runs against Chrome in the app and against fakes in tests.
//
// Rules:
// - The mic opens only on a tap (screen or earbud). Nothing listens in the background.
// - A tap while the coach is speaking or thinking cuts it off and listens.
// - Every turn calls `decide()` synchronously on the final transcript, then plays
//   the `say` lines: the pre-rendered clip when one exists, otherwise synthesis.
// - `needs_llm` plays "One second." while the LLM is asked, with a 6 s deadline.
import {
  brainLines, decide as brainDecide, emptyMemory, initialCoachState,
  type AreaId, type BrainAction, type BrainDecision, type BrainEvent, type CoachState,
  type Decide, type SpokenLine, type UserMemory,
} from '../../../src/brain/index.ts';
import { LatencyLog, type LatencySummary } from './latency.ts';
import type { AudioOut, Clock, CoachStore, LlmClient, MediaKeys, Recognizer } from './ports.ts';

export type VoiceStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline';

export interface VoiceCoachSnapshot {
  readonly status: VoiceStatus;
  /** Words heard so far in the current listen (interim results). */
  readonly interim: string;
  /** The last final transcript the brain acted on. */
  readonly transcript: string;
  readonly lastCue: string | null;
  readonly lastAction: BrainAction | null;
  /** Whether the last turn's first line came from a clip or from synthesis. */
  readonly lastSource: 'clip' | 'synth' | null;
  readonly coach: CoachState;
  readonly sessionActive: boolean;
  /** What the brain asked the screen to show with its last decision (exercise, fault, plan). */
  readonly lastShow: BrainDecision['show'];
  readonly error: string | null;
  readonly latency: {
    /** Recognizer speech-end → first audio. What the user feels. */
    readonly speechEndToAudio: LatencySummary;
    /** Final transcript → first audio. What this code controls. */
    readonly transcriptToAudio: LatencySummary;
  };
}

export interface VoiceCoachPorts {
  readonly recognizer: Recognizer;
  readonly audio: AudioOut;
  readonly store: CoachStore;
  readonly llm: LlmClient;
  readonly mediaKeys: MediaKeys;
  readonly clock: Clock;
  readonly decide?: Decide;
  /** Area used when a turn arrives before any session was started. */
  readonly defaultArea?: AreaId;
  /** Reopen the mic once after the coach asks a yes/no question, so the user can just answer. */
  readonly listenAfterQuestion?: boolean;
}

export const llmDeadlineMs = 6_000;

const llmFallbackLine = brainLines.retry;

export class VoiceCoach {
  private readonly decide: Decide;
  private readonly listeners = new Set<() => void>();
  private readonly speechEndLog = new LatencyLog();
  private readonly transcriptLog = new LatencyLog();
  private state: CoachState = initialCoachState;
  private memory: UserMemory = emptyMemory;
  private generation = 0;
  private llmAbort: AbortController | null = null;
  private speechEndAt: number | null = null;
  private keysActive = false;
  private snapshot: VoiceCoachSnapshot;

  constructor(private readonly ports: VoiceCoachPorts) {
    this.decide = ports.decide ?? brainDecide;
    this.snapshot = {
      status: ports.recognizer.available ? 'idle' : 'offline',
      interim: '', transcript: '', lastCue: null, lastAction: null, lastSource: null,
      coach: this.state, sessionActive: false, lastShow: {}, error: ports.recognizer.available ? null : 'Speech recognition is unavailable in this browser.',
      latency: { speechEndToAudio: this.speechEndLog.summary(), transcriptToAudio: this.transcriptLog.summary() },
    };
  }

  // ── React binding (useSyncExternalStore) ──────────────────────────────────
  readonly subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  readonly getSnapshot = () => this.snapshot;

  private update(patch: Partial<VoiceCoachSnapshot>) {
    this.snapshot = {
      ...this.snapshot, ...patch,
      coach: this.state,
      sessionActive: isActive(this.state),
      latency: { speechEndToAudio: this.speechEndLog.summary(), transcriptToAudio: this.transcriptLog.summary() },
    };
    this.listeners.forEach((listener) => listener());
  }

  /** Restores memory and state saved by an earlier visit. */
  async init(): Promise<void> {
    try {
      const saved = await this.ports.store.load();
      if (saved) { this.state = saved.state; this.memory = saved.memory; }
    } catch { /* A broken store must not block the coach; it starts fresh. */ }
    this.syncMediaKeys();
    this.update({});
  }

  get memorySnapshot(): UserMemory { return this.memory; }

  /** Replaces memory (e.g. demo history) and resets the session. */
  async loadMemory(memory: UserMemory): Promise<void> {
    this.interrupt();
    this.state = initialCoachState;
    this.memory = memory;
    this.syncMediaKeys();
    try { await this.ports.store.save({ state: this.state, memory: this.memory }); } catch { /* still usable in memory */ }
    this.update({ transcript: '', lastCue: null, lastAction: null, lastShow: {} });
  }

  /** Speaks a pack line on request (the exercise page's "Hear it"), interrupting anything else. */
  say(text: string): Promise<void> {
    this.ports.audio.unlock();
    this.interrupt();
    const at = this.ports.clock.now();
    return this.speak([{ text, dynamic: false }], this.generation, { finalAt: at, speechEndAt: null, recorded: true });
  }

  // ── Input ────────────────────────────────────────────────────────────────

  /** The one gesture: screen button or earbud play/pause. */
  tap(): void {
    this.ports.audio.unlock();
    const { status } = this.snapshot;
    if (status === 'listening') { this.ports.recognizer.stop(); return; }
    this.interrupt();
    this.listen();
  }

  /** Feeds a transcript as if it were a final recognition result (typed input, harness). */
  hear(text: string): Promise<void> {
    this.ports.audio.unlock();
    this.interrupt();
    return this.runUtterance(text, this.ports.clock.now(), null);
  }

  /** Screen buttons send brain events directly (start set, end set, pick exercise…). */
  send(event: BrainEvent): Promise<void> {
    this.ports.audio.unlock();
    this.interrupt();
    const turn = this.generation;
    const at = this.ports.clock.now();
    if (event.type !== 'start_session') this.ensureSession();
    return this.deliver(this.apply(this.decide(event, this.state, this.memory, this.ports.clock.wall())), turn, at, null);
  }

  startSession(area: AreaId): Promise<void> {
    return this.send({ type: 'start_session', area, sessionId: `voice:${this.ports.clock.wall()}` });
  }

  endSession(): Promise<void> { return this.send({ type: 'end_session' }); }

  /** Stops speech, any pending LLM call, and any open mic. */
  interrupt(): void {
    this.generation += 1;
    this.ports.audio.stop();
    this.llmAbort?.abort();
    this.llmAbort = null;
    if (this.snapshot.status === 'listening') this.ports.recognizer.abort();
    if (this.snapshot.status !== 'offline' && this.snapshot.status !== 'idle') this.update({ status: 'idle', interim: '' });
  }

  dispose(): void {
    this.interrupt();
    this.ports.mediaKeys.deactivate();
    this.keysActive = false;
    this.listeners.clear();
  }

  // ── Turn loop ────────────────────────────────────────────────────────────

  private listen(): void {
    const { recognizer } = this.ports;
    if (!recognizer.available) { this.update({ status: 'offline', error: 'Speech recognition is unavailable in this browser.' }); return; }
    const turn = this.generation;
    let finished = false;
    this.speechEndAt = null;
    this.update({ status: 'listening', interim: '', error: null });
    recognizer.start({
      onInterim: (text) => { if (turn === this.generation) this.update({ interim: text }); },
      onSpeechEnd: (at) => { if (turn === this.generation) this.speechEndAt = at; },
      onFinal: (text, at) => {
        if (turn !== this.generation || finished) return;
        finished = true;
        void this.runUtterance(text, at, this.speechEndAt ?? at);
      },
      onError: (code) => {
        if (turn !== this.generation) return;
        finished = true;
        if (code === 'network') this.update({ status: 'offline', interim: '', error: 'No connection for speech recognition.' });
        else if (code === 'not-allowed' || code === 'service-not-allowed') this.update({ status: 'idle', interim: '', error: 'Microphone permission was denied.' });
        else if (code === 'no-speech' || code === 'aborted') this.update({ status: 'idle', interim: '' });
        else this.update({ status: 'idle', interim: '', error: `Speech recognition error: ${code}` });
      },
      onEnd: () => {
        if (turn !== this.generation || finished) return;
        finished = true;
        // Heard nothing: go quiet rather than nag mid-set.
        this.update({ status: 'idle', interim: '' });
      },
    });
  }

  private async runUtterance(text: string, finalAt: number, speechEndAt: number | null): Promise<void> {
    const words = text.trim();
    if (!words) { this.update({ status: 'idle', interim: '' }); return; }
    const turn = this.generation;
    this.update({ status: 'thinking', interim: '', transcript: words });
    this.ensureSession();
    const decision = this.apply(this.decide({ type: 'utterance', text: words }, this.state, this.memory, this.ports.clock.wall()));
    await this.deliver(decision, turn, finalAt, speechEndAt);
  }

  /** Starts a session silently when the first turn arrives without one. */
  private ensureSession(): void {
    if (isActive(this.state)) return;
    const area = this.state.area ?? this.ports.defaultArea ?? 'chest';
    const started = this.decide({ type: 'start_session', area, sessionId: `voice:${this.ports.clock.wall()}` }, this.state, this.memory, this.ports.clock.wall());
    this.state = started.state;
    this.memory = started.memory;
  }

  private apply(decision: BrainDecision): BrainDecision {
    this.state = decision.state;
    this.memory = decision.memory;
    void this.ports.store.save({ state: this.state, memory: this.memory }).catch(() => undefined);
    this.syncMediaKeys();
    return decision;
  }

  private async deliver(decision: BrainDecision, turn: number, finalAt: number, speechEndAt: number | null): Promise<void> {
    if (turn !== this.generation) return;
    this.update({ lastAction: decision.action, lastShow: decision.show });
    const timing = { finalAt, speechEndAt, recorded: false };
    if (decision.action !== 'needs_llm') {
      await this.speak(decision.say, turn, timing);
      const asked = this.state.phase === 'awaiting_probe' || this.state.phase === 'awaiting_feel_check';
      if (asked && this.ports.listenAfterQuestion && turn === this.generation && this.snapshot.status === 'idle') this.listen();
      return;
    }

    const question = decision.llm?.text ?? this.snapshot.transcript;
    const abort = new AbortController();
    this.llmAbort = abort;
    const deadline = this.ports.clock.setTimeout(() => abort.abort(), llmDeadlineMs);
    const answer = this.ports.llm.ask(question, this.state, this.memory, abort.signal).catch(() => null);
    await this.speak([{ text: brainLines.oneSec, dynamic: false }], turn, timing, true);
    if (turn !== this.generation) { this.ports.clock.clearTimeout(deadline); return; }
    this.update({ status: 'thinking' });
    const reply = await answer;
    this.ports.clock.clearTimeout(deadline);
    if (this.llmAbort === abort) this.llmAbort = null;
    if (turn !== this.generation) return;
    const line: SpokenLine = reply ? { text: reply.spokenCue, dynamic: true } : { text: llmFallbackLine, dynamic: false };
    await this.speak([line], turn, timing);
  }

  private async speak(
    lines: readonly SpokenLine[], turn: number,
    timing: { finalAt: number; speechEndAt: number | null; recorded: boolean }, keepGoing = false,
  ): Promise<void> {
    for (const line of lines) {
      if (!this.ports.audio.hasClip(line.text)) this.ports.audio.prefetch?.(line.text);
    }
    for (const line of lines) {
      if (turn !== this.generation) return;
      this.update({ status: 'speaking', lastCue: line.text });
      const source = this.ports.audio.hasClip(line.text) ? 'clip' : 'synth';
      await this.ports.audio.play(line.text, {
        dynamic: line.dynamic,
        onStart: (at) => {
          if (turn !== this.generation) return;
          if (timing.recorded) { this.update({ lastSource: source }); return; }
          timing.recorded = true;
          this.transcriptLog.add(at - timing.finalAt);
          if (timing.speechEndAt !== null) this.speechEndLog.add(at - timing.speechEndAt);
          this.update({ lastSource: source });
        },
      });
    }
    if (turn === this.generation && !keepGoing) this.update({ status: 'idle' });
  }

  private syncMediaKeys(): void {
    const active = isActive(this.state);
    if (active && !this.keysActive) { this.ports.mediaKeys.activate(() => this.tap()); this.keysActive = true; }
    else if (!active && this.keysActive) { this.ports.mediaKeys.deactivate(); this.keysActive = false; }
  }
}

function isActive(state: CoachState): boolean {
  return state.sessionId !== null && state.phase !== 'ended';
}
