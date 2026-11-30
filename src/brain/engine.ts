import {
  brainLines, brainThresholds, initialCoachState,
  type BrainAction, type BrainDecision, type BrainEvent, type CoachPhase, type CoachState, type Decide,
  type ExercisePack, type ParsedUtterance, type RegionId, type SpokenLine, type UserMemory,
} from './contract.ts';
import { line, fill, regionPhrase } from './lines.ts';
import { dropHelpfulFix, endSession, ensureSession, findSet, recordBelief, setHelpfulFix, upsertSet, type SetPatch } from './memory.ts';
import { createParser, type ParsedDetail } from './parser.ts';
import { exercisePacks } from './packs/index.ts';
import { brief, lastAreaSession, planFromSession, speakPlan } from './planner.ts';
import { rankFaults } from './ranking.ts';

// The deterministic coach brain (SPT-43). `decide` is pure: same input, same output,
// no I/O, no clock reads. Knowledge comes from packs, personal history from memory.

type Show = BrainDecision['show'];

interface Draft {
  readonly action: BrainAction;
  readonly say: readonly SpokenLine[];
  readonly state: CoachState;
  readonly memory: UserMemory;
  readonly show?: Show;
  readonly llm?: BrainDecision['llm'];
}

const toParsed = ({ polarity: _polarity, ...parsed }: ParsedDetail): ParsedUtterance => parsed;

function showOf(exerciseId: string | null, faultId: string | null): Show {
  const show: { exerciseId?: string; faultId?: string } = {};
  if (exerciseId) show.exerciseId = exerciseId;
  if (faultId) show.faultId = faultId;
  return show;
}

/** Build a `decide` over a given pack registry. Tests use this to add fixture packs. */
export function createDecide(packs: readonly ExercisePack[]): Decide {
  const parse = createParser(packs);
  const packOf = (id: string | null): ExercisePack | null => (id ? packs.find((pack) => pack.id === id) ?? null : null);
  const sessionKey = (state: CoachState) => state.sessionId ?? 'unsessioned';

  /** Where to go once a probe resolves: back into the set if it has not been logged yet. */
  function resumePhase(state: CoachState, memory: UserMemory): CoachPhase {
    if (!state.exerciseId || state.setNumber === 0) return 'post_set';
    const logged = findSet(memory, { sessionId: sessionKey(state), exerciseId: state.exerciseId, setNumber: state.setNumber });
    return logged && state.phase !== 'in_set' ? 'post_set' : 'in_set';
  }

  function fixLines(pack: ExercisePack, faultId: string): SpokenLine[] {
    const fault = pack.faults.find(({ id }) => id === faultId);
    return fault ? [line(fault.fix.focus), line(fault.fix.analogy)] : [];
  }

  /** Ask the best remaining fault's probe, or give its fix when the user confirmed it before. */
  function probeOrFix(pack: ExercisePack, regions: readonly RegionId[], ruledOut: readonly string[], state: CoachState, memory: UserMemory, now: number, text: string, lead: readonly SpokenLine[] = []): Draft {
    const top = rankFaults(pack, regions, memory, ruledOut, now)[0];
    const base = { ...state, exerciseId: pack.id, feltRegions: [...regions], ruledOut: [...ruledOut] };
    if (!top) {
      if (ruledOut.length > 0) {
        // Every known cause was ruled out: coach the basics and a lighter set rather than hand off.
        return { action: 'cue', say: [...lead, line(brainLines.backToBasics), line(pack.how.mentalCue), line(brainLines.goLighter)], memory,
          state: { ...base, phase: resumePhase(state, memory), faultId: null }, show: showOf(pack.id, null) };
      }
      // The pack has no knowledge for this region: hand the open report to the LLM adapter.
      return { action: 'needs_llm', say: [...lead, line(brainLines.oneSec)], memory, state: base,
        show: showOf(pack.id, null), llm: { reason: 'open_question', text } };
    }
    if (top.confirmedBefore) {
      return { action: 'cue', say: [...lead, ...fixLines(pack, top.fault.id)], memory,
        state: { ...base, phase: resumePhase(state, memory), faultId: top.fault.id }, show: showOf(pack.id, top.fault.id) };
    }
    return { action: 'probe', say: [...lead, line(top.fault.probe)], memory,
      state: { ...base, phase: 'awaiting_probe', faultId: top.fault.id }, show: showOf(pack.id, top.fault.id) };
  }

  function selectExercise(exerciseId: string, state: CoachState, memory: UserMemory): Draft {
    const pack = packOf(exerciseId);
    if (!pack) return { action: 'clarify', say: [line(brainLines.whichExercise)], state, memory };
    const same = pack.id === state.exerciseId;
    const remembered = memory.helpfulFix[pack.id]?.faultId;
    const helpful = remembered && pack.faults.some(({ id }) => id === remembered) ? remembered : null;
    const faultId = helpful ?? (same ? state.faultId : null);
    const say = helpful ? [line(brainLines.lastTimeWorked), ...fixLines(pack, helpful)] : [line(pack.how.movement)];
    return { action: 'ack', say, memory, show: showOf(pack.id, faultId),
      state: { ...state, exerciseId: pack.id, faultId, ruledOut: [], feltRegions: [], setNumber: same ? state.setNumber : 0,
        phase: state.phase === 'idle' || state.phase === 'briefing' || state.phase === 'ended' ? state.phase : 'post_set' } };
  }

  function startSet(state: CoachState, memory: UserMemory): Draft {
    return { action: 'ack', say: [line(brainLines.setStart)], memory, show: showOf(state.exerciseId, state.faultId),
      state: { ...state, phase: 'in_set', setNumber: state.setNumber + 1, ruledOut: [], feltRegions: [] } };
  }

  function endSet(state: CoachState, memory: UserMemory, now: number, load: SetPatch = {}): Draft {
    const pack = packOf(state.exerciseId);
    const setNumber = Math.max(1, state.setNumber);
    const next: CoachState = { ...state, phase: 'awaiting_feel_check', setNumber };
    if (!pack) return { action: 'feel_check', say: [line(brainLines.feelCheckGeneric)], state: next, memory };
    const logged = upsertSet(memory, { sessionId: sessionKey(state), exerciseId: pack.id, setNumber },
      { ...load, feltRegions: state.feltRegions, faultId: state.faultId }, now);
    const target = pack.targetRegions[0];
    const say = target ? fill('feelCheck', { region: regionPhrase(target) }) : line(brainLines.feelCheckGeneric);
    return { action: 'feel_check', say: [say], state: next, memory: logged, show: showOf(pack.id, state.faultId) };
  }

  function answerFeelCheck(parsed: ParsedDetail, text: string, state: CoachState, memory: UserMemory, now: number): Draft {
    const pack = packOf(state.exerciseId);
    const targets: readonly RegionId[] = pack?.targetRegions ?? [];
    const regions = parsed.feltRegions;
    const offRegions = regions.filter((region) => !targets.includes(region));
    const outcome = parsed.polarity === 'no' ? 'off'
      : regions.some((region) => targets.includes(region)) ? 'target'
        : regions.length > 0 ? 'off'
          : parsed.polarity === 'yes' ? 'target' : null;
    if (!outcome) return { action: 'clarify', say: [line(brainLines.retry)], state: { ...state, misses: state.misses + 1 }, memory };

    let next = memory;
    if (pack) {
      next = upsertSet(next, { sessionId: sessionKey(state), exerciseId: pack.id, setNumber: Math.max(1, state.setNumber) },
        { outcome, feltRegions: regions, faultId: state.faultId }, now);
      if (state.faultId) {
        next = outcome === 'target' ? setHelpfulFix(next, pack.id, state.faultId, now) : dropHelpfulFix(next, pack.id, state.faultId);
      }
    }
    const after: CoachState = { ...state, phase: 'post_set', feltRegions: offRegions, ruledOut: [] };
    const noted = [line(brainLines.noted)];
    if (outcome === 'off' && pack && offRegions.length > 0) {
      // The fix just tried did not land; look for the next most likely cause.
      const tried = state.faultId ? [state.faultId] : [];
      const followUp = probeOrFix(pack, offRegions, tried, after, next, now, text, noted);
      return { ...followUp, action: 'log_set' };
    }
    const say = outcome === 'off' ? [...noted, line(brainLines.whereFelt)] : noted;
    return { action: 'log_set', say, state: after, memory: next, show: showOf(state.exerciseId, state.faultId) };
  }

  function answerProbe(answer: 'yes' | 'no', text: string, state: CoachState, memory: UserMemory, now: number): Draft {
    const pack = packOf(state.exerciseId);
    const faultId = state.faultId;
    if (!pack || !faultId) return { action: 'ack', say: [line(brainLines.noted)], state, memory };
    if (answer === 'yes') {
      const next = recordBelief(memory, pack.id, faultId, 'confirmed', now);
      return { action: 'cue', say: fixLines(pack, faultId), memory: next,
        state: { ...state, phase: resumePhase(state, next) }, show: showOf(pack.id, faultId) };
    }
    const next = recordBelief(memory, pack.id, faultId, 'ruledOut', now);
    return probeOrFix(pack, state.feltRegions, [...state.ruledOut, faultId], state, next, now, text);
  }

  function report(parsed: ParsedDetail, text: string, state: CoachState, memory: UserMemory, now: number): Draft {
    const exerciseId = parsed.exerciseId ?? state.exerciseId;
    const pack = packOf(exerciseId);
    if (!pack) {
      return { action: 'clarify', say: [line(brainLines.whichExercise)], memory,
        state: { ...state, feltRegions: [...parsed.feltRegions] } };
    }
    const switched = pack.id !== state.exerciseId;
    const base: CoachState = switched
      ? { ...state, exerciseId: pack.id, faultId: null, setNumber: state.phase === 'in_set' ? 1 : 0 }
      : state;
    const offRegions = parsed.feltRegions.filter((region) => !pack.targetRegions.includes(region));
    if (offRegions.length === 0) {
      return { action: 'ack', say: [line(brainLines.onTarget)], memory, show: showOf(pack.id, base.faultId),
        state: { ...base, feltRegions: [...parsed.feltRegions] } };
    }
    return probeOrFix(pack, offRegions, [], base, memory, now, text);
  }

  function logLoad(parsed: ParsedDetail, state: CoachState, memory: UserMemory, now: number): Draft {
    const pack = packOf(parsed.exerciseId ?? state.exerciseId);
    if (!pack) return { action: 'clarify', say: [line(brainLines.whichExercise)], state, memory };
    const upcoming = state.phase === 'idle' || state.phase === 'briefing';
    const setNumber = upcoming ? state.setNumber + 1 : Math.max(1, state.setNumber);
    const next = upsertSet(memory, { sessionId: sessionKey(state), exerciseId: pack.id, setNumber },
      { weightKg: parsed.weightKg, reps: parsed.reps }, now);
    return { action: 'ack', say: [line(brainLines.noted)], memory: next, state: { ...state, exerciseId: pack.id }, show: showOf(pack.id, state.faultId) };
  }

  function utterance(text: string, state: CoachState, memory: UserMemory, now: number): { draft: Draft; parsed: ParsedDetail } {
    const parsed = parse(text, state.phase);
    const go = (draft: Draft) => ({ draft, parsed });

    // Safety first: any possible pain stops the set, whatever else was said.
    if (parsed.intent === 'pain') {
      return go({ action: 'pain_stop', say: [line(brainLines.painStop)], memory, state: { ...state, phase: 'stopped' } });
    }
    if (parsed.intent === 'question') {
      return go({ action: 'needs_llm', say: [line(brainLines.oneSec)], state, memory, llm: { reason: 'open_question', text } });
    }
    if (parsed.confidence < brainThresholds.llmFallback) {
      return go({ action: 'needs_llm', say: [line(brainLines.oneSec)], memory,
        state: { ...state, misses: state.misses + 1 }, llm: { reason: 'low_confidence', text } });
    }
    if (state.phase === 'awaiting_feel_check' && (parsed.intent === 'report' || parsed.intent === 'yes' || parsed.intent === 'no')) {
      return go(answerFeelCheck(parsed, text, state, memory, now));
    }
    switch (parsed.intent) {
      case 'report': return go(report(parsed, text, state, memory, now));
      case 'yes':
      case 'no':
        if (state.phase === 'awaiting_probe') return go(answerProbe(parsed.intent, text, state, memory, now));
        return go({ action: 'ack', say: [line(brainLines.noted)], state, memory });
      case 'done': return go(endSet(state, memory, now, { weightKg: parsed.weightKg, reps: parsed.reps }));
      case 'start_set': return go(startSet(state, memory));
      case 'log_load': return go(logLoad(parsed, state, memory, now));
      case 'select_exercise': return go(parsed.exerciseId ? selectExercise(parsed.exerciseId, state, memory) : { action: 'clarify', say: [line(brainLines.whichExercise)], state, memory });
      default: return go({ action: 'clarify', say: [line(brainLines.retry)], state: { ...state, misses: state.misses + 1 }, memory });
    }
  }

  function endOfSession(state: CoachState, memory: UserMemory, now: number): Draft {
    const ended = state.sessionId ? endSession(memory, state.sessionId, now) : memory;
    const area = state.area ?? packOf(state.exerciseId)?.area ?? null;
    const next: CoachState = { ...state, phase: 'ended' };
    if (!area) return { action: 'plan', say: [line(brainLines.noted)], state: next, memory: ended };
    const hasSets = ended.sets.some((log) => log.sessionId === state.sessionId);
    const source = hasSets ? state.sessionId : lastAreaSession(ended, area, null)?.id ?? null;
    const plan = planFromSession(packs, ended, area, source, now);
    const say = plan.items.length > 0 ? speakPlan(packs, plan) : [line(brainLines.noted)];
    return { action: 'plan', say, state: next, memory: ended, show: { plan } };
  }

  function route(event: BrainEvent, state: CoachState, memory: UserMemory, now: number): { draft: Draft; parsed: ParsedDetail | null } {
    switch (event.type) {
      case 'start_session': {
        const withSession = ensureSession(memory, event.sessionId, event.area, now);
        const b = brief(packs, withSession, event.area, event.sessionId, now);
        const show: { exerciseId?: string; faultId?: string; plan?: NonNullable<Show['plan']> } = { ...showOf(b.exerciseId, b.faultId) };
        if (b.plan) show.plan = b.plan;
        return { parsed: null, draft: { action: 'briefing', say: b.say, memory: withSession, show,
          state: { ...initialCoachState, phase: 'briefing', sessionId: event.sessionId, area: event.area, exerciseId: b.exerciseId, faultId: b.faultId } } };
      }
      case 'select_exercise': return { parsed: null, draft: selectExercise(event.exerciseId, state, memory) };
      case 'start_set': return { parsed: null, draft: startSet(state, memory) };
      case 'end_set': return { parsed: null, draft: endSet(state, memory, now) };
      case 'end_session': return { parsed: null, draft: endOfSession(state, memory, now) };
      case 'utterance': return utterance(event.text, state, memory, now);
    }
  }

  return (event, state, memory, now) => {
    const { draft, parsed } = route(event, state, memory, now);
    const missed = draft.action === 'clarify' || draft.action === 'needs_llm';
    const decision: BrainDecision = {
      action: draft.action,
      say: draft.say,
      state: missed ? draft.state : { ...draft.state, misses: 0 },
      memory: draft.memory,
      parsed: parsed ? toParsed(parsed) : null,
      show: draft.show ?? {},
      ...(draft.llm ? { llm: draft.llm } : {}),
    };
    return decision;
  };
}

/** The coach brain over the shipped pack registry. */
export const decide: Decide = createDecide(exercisePacks);
