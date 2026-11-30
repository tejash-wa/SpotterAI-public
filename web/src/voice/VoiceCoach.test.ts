import { describe, expect, it } from 'vitest';

import {
  brainLines, decide as brainDecide, emptyMemory, initialCoachState, packById,
  type BrainDecision, type Decide,
} from '../../../src/brain/index.ts';
import { workoutTurnRequest } from './coachClient.ts';
import { reviveSaved } from './idbStore.ts';
import { percentile } from './latency.ts';
import { silentWav } from './mediaSession.ts';
import type { AudioOut, Clock, CoachStore, LlmClient, MediaKeys, PlayResult, Recognizer, RecognizerHandlers, SavedCoach } from './ports.ts';
import { llmDeadlineMs, VoiceCoach } from './VoiceCoach.ts';

const pecFly = packById('seated-pec-fly')!;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

class FakeClock implements Clock {
  t = 1_000;
  private timers: { at: number; fn: () => void; id: number }[] = [];
  private next = 0;
  now() { return this.t; }
  wall() { return 1_700_000_000_000 + this.t; }
  setTimeout(fn: () => void, ms: number) { const id = this.next += 1; this.timers.push({ at: this.t + ms, fn, id }); return id; }
  clearTimeout(handle: unknown) { this.timers = this.timers.filter((timer) => timer.id !== handle); }
  advance(ms: number) {
    this.t += ms;
    const due = this.timers.filter((timer) => timer.at <= this.t);
    this.timers = this.timers.filter((timer) => timer.at > this.t);
    due.forEach((timer) => timer.fn());
  }
}

class FakeRecognizer implements Recognizer {
  available = true;
  handlers: RecognizerHandlers | null = null;
  starts = 0; stops = 0; aborts = 0;
  start(handlers: RecognizerHandlers) { this.handlers = handlers; this.starts += 1; }
  stop() { this.stops += 1; }
  abort() { this.aborts += 1; this.handlers = null; }
}

/** Clip lines start `clipMs` after play; others `synthMs`. Playback ends on `finishAll()`. */
class FakeAudio implements AudioOut {
  played: { text: string; source: 'clip' | 'synth' }[] = [];
  stops = 0; unlocks = 0;
  private pending: (() => void)[] = [];
  constructor(private readonly clock: FakeClock, private readonly clips: Set<string>, private readonly clipMs = 4, private readonly synthMs = 300) {}
  hasClip(text: string) { return this.clips.has(text); }
  unlock() { this.unlocks += 1; }
  stop() { this.stops += 1; const pending = this.pending; this.pending = []; pending.forEach((finish) => finish()); }
  play(text: string, opts: { dynamic: boolean; onStart: (at: number) => void }): Promise<PlayResult> {
    const source = this.clips.has(text) ? 'clip' : 'synth';
    this.played.push({ text, source });
    this.clock.t += source === 'clip' ? this.clipMs : this.synthMs;
    const at = this.clock.t;
    opts.onStart(at);
    return new Promise((resolve) => { this.pending.push(() => resolve({ firstAudioAt: at, source })); });
  }
  async finishAll() {
    for (let i = 0; i < 10 && this.pending.length; i += 1) {
      const pending = this.pending; this.pending = [];
      pending.forEach((finish) => finish());
      await flush();
    }
  }
}

class MemoryStore implements CoachStore {
  saved: SavedCoach | null = null;
  saves = 0;
  constructor(initial: SavedCoach | null = null) { this.saved = initial; }
  async load() { return this.saved; }
  async save(value: SavedCoach) { this.saved = value; this.saves += 1; }
}

class FakeKeys implements MediaKeys {
  onPress: (() => void) | null = null;
  activations = 0; deactivations = 0;
  activate(onPress: () => void) { this.onPress = onPress; this.activations += 1; }
  deactivate() { this.onPress = null; this.deactivations += 1; }
}

function allPackLines(): Set<string> {
  const lines = new Set<string>(Object.values(brainLines));
  for (const fault of pecFly.faults) { lines.add(fault.probe); lines.add(fault.fix.focus); lines.add(fault.fix.analogy); }
  return lines;
}

function setup(options: { decide?: Decide; llm?: LlmClient; store?: MemoryStore; clips?: Set<string> } = {}) {
  const clock = new FakeClock();
  const recognizer = new FakeRecognizer();
  const audio = new FakeAudio(clock, options.clips ?? allPackLines());
  const store = options.store ?? new MemoryStore();
  const keys = new FakeKeys();
  const llm: LlmClient = options.llm ?? { ask: async () => null };
  const coach = new VoiceCoach({ recognizer, audio, store, llm, mediaKeys: keys, clock, ...(options.decide ? { decide: options.decide } : {}) });
  return { clock, recognizer, audio, store, keys, coach };
}

/** Taps, speaks `text`, and lets the recognizer report speech end `gapMs` before the final. */
function say(ctx: ReturnType<typeof setup>, text: string, gapMs = 250) {
  ctx.coach.tap();
  const handlers = ctx.recognizer.handlers!;
  handlers.onInterim(text.split(' ')[0]!);
  handlers.onSpeechEnd(ctx.clock.t);
  ctx.clock.t += gapMs;
  handlers.onFinal(text, ctx.clock.t);
}

describe('VoiceCoach turn loop', () => {
  it('does not open the mic until tapped', () => {
    const ctx = setup();
    expect(ctx.recognizer.starts).toBe(0);
    expect(ctx.coach.getSnapshot().status).toBe('idle');
    ctx.coach.tap();
    expect(ctx.recognizer.starts).toBe(1);
    expect(ctx.coach.getSnapshot().status).toBe('listening');
    expect(ctx.audio.unlocks).toBe(1);
  });

  it('shows interim words, then plays the brain reply from clips and records latency', async () => {
    const ctx = setup();
    ctx.coach.tap();
    ctx.recognizer.handlers!.onInterim('doing pec');
    expect(ctx.coach.getSnapshot().interim).toBe('doing pec');
    ctx.recognizer.handlers!.onSpeechEnd(ctx.clock.t);
    ctx.clock.t += 250;
    ctx.recognizer.handlers!.onFinal('doing pec fly, feeling it in my shoulder', ctx.clock.t);

    const expected = brainDecide({ type: 'utterance', text: 'doing pec fly, feeling it in my shoulder' }, initialCoachState, emptyMemory, ctx.clock.t);
    const lines = expected.say.map((line) => line.text);
    expect(ctx.audio.played[0]).toEqual({ text: lines[0], source: 'clip' });
    const snap = ctx.coach.getSnapshot();
    expect(snap.status).toBe('speaking');
    expect(snap.transcript).toBe('doing pec fly, feeling it in my shoulder');
    expect(snap.lastAction).toBe(expected.action);
    expect(snap.latency.transcriptToAudio.last).toBe(4);
    expect(snap.latency.speechEndToAudio.last).toBe(254);

    await ctx.audio.finishAll();
    expect(ctx.audio.played.map((line) => line.text)).toEqual(lines);
    expect(ctx.coach.getSnapshot().lastCue).toBe(lines.at(-1));
  });

  it('falls back to synthesis for a line without a clip', async () => {
    const ctx = setup({ clips: new Set() });
    say(ctx, 'it hurts');
    expect(ctx.audio.played[0]).toEqual({ text: brainLines.painStop, source: 'synth' });
    expect(ctx.coach.getSnapshot().lastAction).toBe('pain_stop');
    await ctx.audio.finishAll();
    expect(ctx.coach.getSnapshot().lastSource).toBe('synth');
  });

  it('a tap while speaking stops speech and listens again', async () => {
    const ctx = setup();
    say(ctx, 'doing pec fly, feeling it in my shoulder');
    expect(ctx.coach.getSnapshot().status).toBe('speaking');
    ctx.coach.tap();
    await flush();
    expect(ctx.audio.stops).toBeGreaterThan(0);
    expect(ctx.recognizer.starts).toBe(2);
    expect(ctx.coach.getSnapshot().status).toBe('listening');
    // The cut-off reply must not continue with its second line.
    expect(ctx.audio.played).toHaveLength(1);
  });

  it('a tap while listening finishes the listen instead of restarting it', () => {
    const ctx = setup();
    ctx.coach.tap();
    ctx.coach.tap();
    expect(ctx.recognizer.stops).toBe(1);
    expect(ctx.recognizer.starts).toBe(1);
  });

  it('goes quiet when nothing was heard and offline on a network error', () => {
    const ctx = setup();
    ctx.coach.tap();
    ctx.recognizer.handlers!.onError('no-speech');
    ctx.recognizer.handlers!.onEnd();
    expect(ctx.coach.getSnapshot().status).toBe('idle');
    expect(ctx.audio.played).toHaveLength(0);
    ctx.coach.tap();
    ctx.recognizer.handlers!.onError('network');
    ctx.recognizer.handlers!.onEnd();
    expect(ctx.coach.getSnapshot().status).toBe('offline');
  });

  it('reports offline when the browser has no recognizer', () => {
    const ctx = setup();
    ctx.recognizer.available = false;
    const coach = new VoiceCoach({ recognizer: ctx.recognizer, audio: ctx.audio, store: ctx.store, llm: { ask: async () => null }, mediaKeys: ctx.keys, clock: ctx.clock });
    expect(coach.getSnapshot().status).toBe('offline');
    coach.tap();
    expect(ctx.recognizer.starts).toBe(0);
  });
});

describe('VoiceCoach LLM fallback', () => {
  const needsLlm: Decide = (event, state, memory, now) => {
    if (event.type !== 'utterance') return brainDecide(event, state, memory, now);
    const decision: BrainDecision = { action: 'needs_llm', say: [], state, memory, parsed: null, show: {}, llm: { reason: 'open_question', text: event.text } };
    return decision;
  };

  it('says "One second." first, then speaks the LLM reply', async () => {
    let asked: string | null = null;
    const ctx = setup({ decide: needsLlm, llm: { ask: async (text) => { asked = text; return { spokenCue: 'Try 25 kilos for 10 reps.' }; } } });
    say(ctx, 'what weight should I use next?');
    expect(ctx.audio.played[0]).toEqual({ text: brainLines.oneSec, source: 'clip' });
    expect(ctx.coach.getSnapshot().latency.transcriptToAudio.last).toBe(4);
    await ctx.audio.finishAll();
    expect(asked).toBe('what weight should I use next?');
    expect(ctx.audio.played[1]).toEqual({ text: 'Try 25 kilos for 10 reps.', source: 'synth' });
    expect(ctx.coach.getSnapshot().status).toBe('idle');
  });

  it('gives up after the 6 s deadline and plays the fixed retry line', async () => {
    let aborted = false;
    const llm: LlmClient = { ask: (_text, _state, _memory, signal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => { aborted = true; resolve(null); });
    }) };
    const ctx = setup({ decide: needsLlm, llm });
    say(ctx, 'how long should I rest?');
    await ctx.audio.finishAll();
    expect(ctx.coach.getSnapshot().status).toBe('thinking');
    ctx.clock.advance(llmDeadlineMs);
    await flush();
    expect(aborted).toBe(true);
    expect(ctx.audio.played.at(-1)).toEqual({ text: brainLines.retry, source: 'clip' });
  });

  it('a tap during the LLM wait cancels the request', async () => {
    let signalRef: AbortSignal | null = null;
    const llm: LlmClient = { ask: (_t, _s, _m, signal) => { signalRef = signal; return new Promise(() => undefined); } };
    const ctx = setup({ decide: needsLlm, llm });
    say(ctx, 'how long should I rest?');
    ctx.coach.tap();
    expect(signalRef!.aborted).toBe(true);
    expect(ctx.coach.getSnapshot().status).toBe('listening');
  });
});

describe('VoiceCoach persistence and earbud keys', () => {
  it('starts a session on the first turn, saves memory and state, and arms earbud keys', async () => {
    const ctx = setup();
    say(ctx, 'doing pec fly, feeling it in my shoulder');
    await flush();
    expect(ctx.store.saved?.state.sessionId).toMatch(/^voice:/);
    expect(ctx.store.saved?.state.faultId).toBe(pecFly.faults[0]!.id);
    expect(ctx.keys.activations).toBe(1);
    await ctx.audio.finishAll();

    // The earbud press behaves exactly like a screen tap.
    ctx.keys.onPress!();
    expect(ctx.coach.getSnapshot().status).toBe('listening');

    const ending = ctx.coach.endSession();
    await ctx.audio.finishAll();
    await ending;
    expect(ctx.keys.deactivations).toBe(1);
  });

  it('restores saved state on init', async () => {
    const saved: SavedCoach = { state: { ...initialCoachState, phase: 'in_set', sessionId: 's1', area: 'chest', exerciseId: 'seated-pec-fly', setNumber: 2 }, memory: emptyMemory };
    const ctx = setup({ store: new MemoryStore(saved) });
    await ctx.coach.init();
    expect(ctx.coach.getSnapshot().coach.setNumber).toBe(2);
    expect(ctx.coach.getSnapshot().sessionActive).toBe(true);
    expect(ctx.keys.activations).toBe(1);
  });

  it('rejects stored memory that fails the shared schema', () => {
    expect(reviveSaved({ state: initialCoachState, memory: { version: 2 } })).toBeNull();
    expect(reviveSaved({ state: 'junk', memory: emptyMemory })?.state).toEqual(initialCoachState);
  });
});

describe('voice helpers', () => {
  it('computes nearest-rank percentiles', () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
  });

  it('builds a schema-valid workout-turn request from coach state', () => {
    const request = workoutTurnRequest('how many sets left?', { ...initialCoachState, phase: 'awaiting_feel_check', sessionId: 's', exerciseId: 'seated-pec-fly', setNumber: 1 }, emptyMemory);
    expect(request.context.phase).toBe('post_set_checkin');
    expect(request.context.totalSets).toBe(pecFly.loading.sets);
  });

  it('writes a valid silent WAV header', () => {
    const wav = silentWav(1, 8_000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(wav.length).toBe(44 + 8_000);
    expect(wav[100]).toBe(0x80);
  });
});
