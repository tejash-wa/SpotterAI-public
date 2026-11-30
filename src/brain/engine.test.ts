import { performance } from 'node:perf_hooks';
import { describe, expect, test } from 'vitest';

import {
  brainLines, brainTemplates, brainThresholds, emptyMemory, initialCoachState, UserMemorySchema,
  type BrainDecision, type BrainEvent, type CoachState, type UserMemory,
} from './contract';
import { demoMemory } from './demoMemory';
import { createDecide, decide } from './engine';
import { exercisePacks } from './packs/index';
import { seatedPecFly } from './packs/seatedPecFly';
import { seatedRowFixture } from './testFixtures';

const now = Date.UTC(2026, 11, 1, 18);
const minute = 60_000;
const day = 24 * 60 * minute;
const fault = (id: string) => {
  const found = seatedPecFly.faults.find((f) => f.id === id);
  if (!found) throw new Error(`missing fault ${id}`);
  return found;
};
const rollForward = fault('shoulders_roll_forward');
const elbowsBack = fault('elbows_behind_body');
const text = (d: BrainDecision) => d.say.map(({ text: t }) => t).join(' ');

// ── Spoken-line policy ─────────────────────────────────────────────────────────

const packStrings = new Set(
  [...exercisePacks, seatedRowFixture].flatMap((pack) => [
    pack.how.movement, pack.how.mentalCue, ...pack.how.position,
    ...pack.faults.flatMap((f) => [f.probe, f.fix.focus, f.fix.analogy]),
  ]),
);
const fixedLines = new Set<string>(Object.values(brainLines));
const templatePatterns = Object.values(brainTemplates).map((template) =>
  new RegExp(`^${template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+)')}$`));

function expectAllowedLines(decision: BrainDecision) {
  for (const spoken of decision.say) {
    const allowed = packStrings.has(spoken.text) || fixedLines.has(spoken.text) || templatePatterns.some((re) => re.test(spoken.text));
    expect(allowed, `unexpected line: ${spoken.text}`).toBe(true);
    expect(spoken.dynamic, `dynamic flag for: ${spoken.text}`).toBe(/\d/.test(spoken.text));
  }
  if (decision.action === 'cue') {
    const words = decision.say.map(({ text: t }) => t).join(' ').split(/\s+/).length;
    expect(words).toBeLessThanOrEqual(brainThresholds.maxCueWords);
  }
}

// ── The slice, step by step (chest day, pec fly) ───────────────────────────────

interface Step {
  readonly name: string;
  readonly event: BrainEvent;
  readonly at?: number;
  readonly check: (d: BrainDecision) => void;
}

function run(steps: readonly Step[], state: CoachState, memory: UserMemory) {
  let s = state;
  let m = memory;
  const decisions: BrainDecision[] = [];
  for (const step of steps) {
    const d = decide(step.event, s, m, step.at ?? now);
    expectAllowedLines(d);
    expect(() => UserMemorySchema.parse(d.memory)).not.toThrow();
    step.check(d);
    decisions.push(d);
    s = d.state;
    m = d.memory;
  }
  return { state: s, memory: m, decisions };
}

const slice: readonly Step[] = [
  {
    name: 'briefing names the back of the shoulder, the opening fix and a lighter first set',
    event: { type: 'start_session', area: 'chest', sessionId: 'chest-2' },
    check: (d) => {
      expect(d.action).toBe('briefing');
      expect(text(d)).toContain('Last chest day, you felt the seated pec fly in the back of the shoulder.');
      expect(text(d)).toContain(rollForward.fix.focus);
      expect(d.say).toContainEqual({ text: 'Go lighter on the first set: 25 kilos.', dynamic: true });
      expect(d.state).toMatchObject({ phase: 'briefing', exerciseId: 'seated-pec-fly', faultId: rollForward.id });
      expect(d.show.plan?.items[0]).toMatchObject({ exerciseId: 'seated-pec-fly', weightKg: 25 });
    },
  },
  {
    name: 'a set starts',
    event: { type: 'start_set' },
    check: (d) => expect(d.state).toMatchObject({ phase: 'in_set', setNumber: 1 }),
  },
  {
    name: 'a mid-set report asks the top fault probe',
    event: { type: 'utterance', text: 'doing pec fly, feeling it in my shoulder' },
    check: (d) => {
      expect(d.action).toBe('probe');
      expect(d.say).toEqual([{ text: rollForward.probe, dynamic: false }]);
      expect(d.state).toMatchObject({ phase: 'awaiting_probe', faultId: rollForward.id });
      expect(d.parsed?.intent).toBe('report');
    },
  },
  {
    name: 'no moves to the next fault and remembers the ruled-out one',
    event: { type: 'utterance', text: 'nahi' },
    check: (d) => {
      expect(d.action).toBe('probe');
      expect(d.say[0]?.text).toBe(elbowsBack.probe);
      expect(d.state.ruledOut).toEqual([rollForward.id]);
      expect(d.memory.faultBeliefs['seated-pec-fly']?.[rollForward.id]).toMatchObject({ ruledOut: 1, confirmed: 0 });
    },
  },
  {
    name: 'yes gives the fix and remembers the confirmation',
    event: { type: 'utterance', text: 'yes' },
    check: (d) => {
      expect(d.action).toBe('cue');
      expect(text(d)).toBe(`${elbowsBack.fix.focus} ${elbowsBack.fix.analogy}`);
      expect(d.state).toMatchObject({ phase: 'in_set', faultId: elbowsBack.id });
      expect(d.memory.faultBeliefs['seated-pec-fly']?.[elbowsBack.id]).toMatchObject({ confirmed: 1 });
    },
  },
  {
    name: 'done asks the feel check with the target region and logs the set',
    event: { type: 'utterance', text: 'ho gaya' },
    at: now + 2 * minute,
    check: (d) => {
      expect(d.action).toBe('feel_check');
      expect(d.say).toEqual([{ text: 'Did you feel it in your middle chest?', dynamic: false }]);
      expect(d.memory.sets.filter((s) => s.sessionId === 'chest-2')).toHaveLength(1);
    },
  },
  {
    name: 'feeling it in the chest marks the set on target and remembers the fix',
    event: { type: 'utterance', text: 'haan, chest mein' },
    at: now + 3 * minute,
    check: (d) => {
      expect(d.action).toBe('log_set');
      expect(d.memory.sets.find((s) => s.sessionId === 'chest-2')).toMatchObject({ outcome: 'target', faultId: elbowsBack.id, feltRegions: ['chest.middle'] });
      expect(d.memory.helpfulFix['seated-pec-fly']).toEqual({ faultId: elbowsBack.id, at: now + 3 * minute });
    },
  },
  {
    name: 'the load is logged against the set',
    event: { type: 'utterance', text: '30 kilo 12 reps' },
    check: (d) => {
      expect(d.action).toBe('ack');
      expect(d.memory.sets.find((s) => s.sessionId === 'chest-2')).toMatchObject({ weightKg: 30, reps: 12 });
    },
  },
  {
    name: 'the plan steps the weight up after clean reps at the top of the range',
    event: { type: 'end_session' },
    at: now + 40 * minute,
    check: (d) => {
      expect(d.action).toBe('plan');
      expect(d.show.plan).toEqual({ area: 'chest', items: [{
        exerciseId: 'seated-pec-fly', sets: 3, reps: [10, 12], weightKg: 32.5, activationSet: null, openingFaultId: elbowsBack.id,
      }] });
      expect(d.say).toContainEqual({ text: 'Seated pec fly: 3 sets of 10 to 12 reps at 32.5 kilos.', dynamic: true });
      expect(d.memory.sessions.find((s) => s.id === 'chest-2')?.endedAt).toBe(now + 40 * minute);
    },
  },
  {
    name: 'the next session opens with the fix that worked',
    event: { type: 'start_session', area: 'chest', sessionId: 'chest-3' },
    at: now + 3 * day,
    check: (d) => {
      expect(d.action).toBe('briefing');
      expect(d.say.map((l) => l.text)).toEqual([brainLines.lastTimeWorked, elbowsBack.fix.focus, elbowsBack.fix.analogy]);
      expect(d.state.faultId).toBe(elbowsBack.id);
    },
  },
  { name: 'a set starts', event: { type: 'start_set' }, at: now + 3 * day, check: (d) => expect(d.state.phase).toBe('in_set') },
  {
    name: 'a fault confirmed before gets its fix straight away',
    event: { type: 'utterance', text: 'feeling it in my shoulder' },
    at: now + 3 * day,
    check: (d) => {
      // elbows_behind_body: prior 0.45 × (1 + 1) beats shoulders_roll_forward: 0.55 / (1 + 1).
      expect(d.action).toBe('cue');
      expect(d.say[0]?.text).toBe(elbowsBack.fix.focus);
    },
  },
];

describe('the chest-day slice', () => {
  test('runs end to end from demo memory', () => {
    const { decisions } = run(slice, initialCoachState, demoMemory(now));
    expect(decisions).toHaveLength(slice.length);
  });

  // Also report each step by name, so a failure points at the slice step.
  slice.forEach((step, index) => {
    test(`step ${index + 1}: ${step.name}`, () => {
      run(slice.slice(0, index + 1), initialCoachState, demoMemory(now));
    });
  });
});

// ── Branches off the main path ─────────────────────────────────────────────────

const inSet: CoachState = { ...initialCoachState, phase: 'in_set', sessionId: 's', area: 'chest', exerciseId: 'seated-pec-fly', setNumber: 1 };

describe('decisions', () => {
  test('no on every fault resets the basics instead of handing off', () => {
    const shoulderFaults = seatedPecFly.faults.filter((fault) => fault.feltRegions.includes('shoulders.front')).length;
    const { decisions } = run([
      { name: 'report', event: { type: 'utterance', text: 'feeling it in my shoulder' }, check: (d) => expect(d.action).toBe('probe') },
      ...Array.from({ length: shoulderFaults - 1 }, () => (
        { name: 'no', event: { type: 'utterance', text: 'no' } as const, check: (d: BrainDecision) => expect(d.action).toBe('probe') })),
      { name: 'no', event: { type: 'utterance', text: 'no' }, check: (d) => expect(d.say.map(({ text }) => text)).toEqual([brainLines.backToBasics, seatedPecFly.how.mentalCue, brainLines.goLighter]) },
    ], inSet, emptyMemory);
    expect(decisions[shoulderFaults]?.state).toMatchObject({ phase: 'in_set', faultId: null });
  });

  test.each([
    ['shoulder mein dard ho raha hai', 'in_set'],
    ['it hurts', 'awaiting_probe'],
    ['sharp pinch, yes', 'awaiting_probe'],
    ['pane in my shoulder', 'awaiting_feel_check'],
    ['dard', 'briefing'],
  ] as const)('pain stops the set: "%s" during %s', (utterance, phase) => {
    const d = decide({ type: 'utterance', text: utterance }, { ...inSet, phase, faultId: rollForward.id }, demoMemory(now), now);
    expect(d.action).toBe('pain_stop');
    expect(d.say).toEqual([{ text: brainLines.painStop, dynamic: false }]);
    expect(d.state.phase).toBe('stopped');
    expect(d.memory).toEqual(demoMemory(now));
  });

  test.each([
    ['how many sets should I do?', 'open_question'],
    ['banana telephone', 'low_confidence'],
  ] as const)('"%s" goes to the LLM adapter (%s)', (utterance, reason) => {
    const d = decide({ type: 'utterance', text: utterance }, inSet, emptyMemory, now);
    expect(d.action).toBe('needs_llm');
    expect(d.llm).toEqual({ reason, text: utterance });
    expect(d.say).toEqual([{ text: brainLines.oneSec, dynamic: false }]);
  });

  test('an off feel check probes the next cause, skipping the fix just tried', () => {
    const state: CoachState = { ...inSet, phase: 'awaiting_feel_check', faultId: rollForward.id };
    const d = decide({ type: 'utterance', text: 'no, back of my shoulder' }, state, emptyMemory, now);
    expect(d.action).toBe('log_set');
    expect(d.say.map((l) => l.text)).toEqual([brainLines.noted, elbowsBack.probe]);
    expect(d.memory.sets[0]).toMatchObject({ outcome: 'off', feltRegions: ['shoulders.rear'], faultId: rollForward.id });
  });

  test('a report on the target region is acknowledged', () => {
    const d = decide({ type: 'utterance', text: 'feeling it in my chest' }, inSet, emptyMemory, now);
    expect(d.action).toBe('ack');
    expect(d.say[0]?.text).toBe(brainLines.onTarget);
  });

  test('the demo-memory plan reduces the load after an off set', () => {
    const memory = decide({ type: 'start_session', area: 'chest', sessionId: 'fresh' }, initialCoachState, demoMemory(now), now).memory;
    const d = decide({ type: 'end_session' }, { ...initialCoachState, phase: 'post_set', sessionId: 'fresh', area: 'chest' }, memory, now);
    // 30 kg less 15 % (shoulders_roll_forward) is 25.5, rounded down to the 2.5 kg step.
    expect(d.show.plan?.items).toEqual([{
      exerciseId: 'seated-pec-fly', sets: 3, reps: [10, 12], weightKg: 25, activationSet: null, openingFaultId: rollForward.id,
    }]);
  });

  test('a session with no history gets the plain briefing', () => {
    const d = decide({ type: 'start_session', area: 'chest', sessionId: 'first' }, initialCoachState, emptyMemory, now);
    expect(d.say).toEqual([{ text: 'Chest day. Tap a muscle or tell me your first exercise.', dynamic: false }]);
    expect(d.memory.sessions).toEqual([{ id: 'first', area: 'chest', startedAt: now, endedAt: null }]);
  });
});

// ── Seated row "biceps" (fixture now; the SPT-44 pack once it lands) ───────────

describe('seated row felt in the biceps', () => {
  const withRow = createDecide([...exercisePacks.filter((p) => p.id !== seatedRowFixture.id), seatedRowFixture]);

  test('probes pulling with the hands, then plans an activation set', () => {
    const state: CoachState = { ...initialCoachState, phase: 'in_set', sessionId: 'back-1', area: 'back', setNumber: 1 };
    const probe = withRow({ type: 'utterance', text: 'doing seated row, feeling it in my biceps' }, state, emptyMemory, now);
    expect(probe.action).toBe('probe');
    expect(probe.say[0]?.text).toBe(seatedRowFixture.faults[0]?.probe);

    const fix = withRow({ type: 'utterance', text: 'haan' }, probe.state, probe.memory, now);
    expect(fix.action).toBe('cue');
    expect(fix.say[0]?.text).toBe('Lead with your elbows and let your hands just hold on.');

    const done = withRow({ type: 'utterance', text: 'done, 40 kilo 10 reps' }, fix.state, fix.memory, now);
    const off = withRow({ type: 'utterance', text: 'nahi, biceps' }, done.state, done.memory, now);
    const plan = withRow({ type: 'end_session' }, off.state, off.memory, now);
    expect(plan.show.plan?.items[0]).toMatchObject({ exerciseId: 'seated-cable-row', weightKg: 40, activationSet: { reps: 3, weightKg: 20 } });
    expect(plan.say.map((l) => l.text)).toContain('Warm up first with 3 light reps at 20 kilos.');
  });

  const shippedRow = exercisePacks.find((p) => p.spoken.includes('seated row'));
  test.skipIf(!shippedRow)('the shipped seated row pack probes a biceps report', () => {
    const d = decide({ type: 'utterance', text: 'doing seated row, feeling it in my biceps' },
      { ...initialCoachState, phase: 'in_set', setNumber: 1 }, emptyMemory, now);
    expect(['probe', 'cue']).toContain(d.action);
    expect(d.show.exerciseId).toBe(shippedRow?.id);
  });
});

// ── Purity and speed ──────────────────────────────────────────────────────────

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('engine properties', () => {
  test('decide is pure: frozen inputs, identical output for identical input', () => {
    const memory = deepFreeze(demoMemory(now));
    const state = deepFreeze({ ...inSet });
    const event: BrainEvent = { type: 'utterance', text: 'doing pec fly, feeling it in my shoulder' };
    expect(decide(event, state, memory, now)).toEqual(decide(event, state, memory, now));
    expect(memory).toEqual(demoMemory(now));
  });

  test('a decision takes under 5 ms', () => {
    // Memory with a realistic history: 60 sessions × 12 sets.
    const base = demoMemory(now);
    const memory: UserMemory = {
      ...base,
      sessions: [...base.sessions, ...Array.from({ length: 60 }, (_, i) => ({ id: `h${i}`, area: 'chest' as const, startedAt: now - (i + 4) * day, endedAt: now - (i + 4) * day + 45 * minute }))],
      sets: [...base.sets, ...Array.from({ length: 720 }, (_, i) => ({
        sessionId: `h${Math.floor(i / 12)}`, exerciseId: 'seated-pec-fly', setNumber: (i % 12) + 1, weightKg: 30, reps: 10,
        feltRegions: ['shoulders.rear' as const], faultId: null, outcome: 'off' as const, at: now - (Math.floor(i / 12) + 4) * day + i * minute,
      }))],
    };
    const events: readonly [BrainEvent, CoachState][] = [
      [{ type: 'start_session', area: 'chest', sessionId: 'bench' }, initialCoachState],
      [{ type: 'utterance', text: 'pec deck kar raha hoon, kandhe mein lag raha hai' }, inSet],
      [{ type: 'utterance', text: 'nahi' }, { ...inSet, phase: 'awaiting_probe', faultId: rollForward.id, feltRegions: ['shoulders.front'] }],
      [{ type: 'utterance', text: 'done, 30 kilo 10 reps' }, inSet],
      [{ type: 'end_session' }, { ...inSet, sessionId: 'h0' }],
    ];
    for (let i = 0; i < 50; i += 1) for (const [event, state] of events) decide(event, state, memory, now);
    const timings: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      for (const [event, state] of events) {
        const start = performance.now();
        decide(event, state, memory, now);
        timings.push(performance.now() - start);
      }
    }
    timings.sort((a, b) => a - b);
    const p99 = timings[Math.floor(timings.length * 0.99)] ?? Infinity;
    expect(p99).toBeLessThan(5);
  });
});
