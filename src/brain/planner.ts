import { bodyAreas } from './regions.ts';
import { brainLines, type AreaId, type ExercisePack, type PlanItem, type RegionId, type SessionPlan, type SetLog, type SpokenLine, type UserMemory } from './contract.ts';
import { fill, line, regionPhrase } from './lines.ts';
import { rankFaults } from './ranking.ts';

// Session briefing and next-session planner (SPT-43). Pure functions of memory.

type Session = UserMemory['sessions'][number];

/** Round down to the machine's smallest jump, never below one jump. */
export function roundDownToStep(weightKg: number, stepKg: number): number {
  const steps = Math.floor(weightKg / stepKg + 1e-9);
  return Math.round(Math.max(1, steps) * stepKg * 100) / 100;
}

/** The most recent session for this area that logged at least one set. */
export function lastAreaSession(memory: UserMemory, area: AreaId, excludeId: string | null): Session | null {
  const withSets = new Set(memory.sets.map((log) => log.sessionId));
  return [...memory.sessions]
    .filter((session) => session.area === area && session.id !== excludeId && withSets.has(session.id))
    .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
}

interface ExerciseHistory {
  readonly pack: ExercisePack;
  readonly logs: readonly SetLog[];
  readonly offLogs: readonly SetLog[];
  readonly lastWeightKg: number | null;
}

function historyFor(packs: readonly ExercisePack[], memory: UserMemory, sessionId: string): ExerciseHistory[] {
  const logs = memory.sets.filter((log) => log.sessionId === sessionId).sort((a, b) => a.at - b.at);
  const order: string[] = [];
  for (const log of logs) if (!order.includes(log.exerciseId)) order.push(log.exerciseId);
  const histories: ExerciseHistory[] = [];
  for (const exerciseId of order) {
    const pack = packs.find(({ id }) => id === exerciseId);
    if (!pack) continue;
    const own = logs.filter((log) => log.exerciseId === exerciseId).sort((a, b) => a.setNumber - b.setNumber);
    const weighted = own.filter((log) => log.weightKg !== null);
    histories.push({
      pack, logs: own, offLogs: own.filter((log) => log.outcome === 'off'),
      lastWeightKg: weighted[weighted.length - 1]?.weightKg ?? null,
    });
  }
  return histories;
}

function mostCommonRegion(logs: readonly SetLog[]): RegionId | null {
  const counts = new Map<RegionId, number>();
  for (const log of logs) for (const region of log.feltRegions) counts.set(region, (counts.get(region) ?? 0) + 1);
  let best: RegionId | null = null;
  for (const [region, count] of counts) if (best === null || count > (counts.get(best) ?? 0)) best = region;
  return best;
}

function openingFaultId(history: ExerciseHistory, memory: UserMemory, now: number): string | null {
  const remembered = memory.helpfulFix[history.pack.id]?.faultId;
  if (remembered && history.pack.faults.some(({ id }) => id === remembered)) return remembered;
  if (history.offLogs.length === 0) return null;
  const regions = history.offLogs.flatMap((log) => log.feltRegions);
  return rankFaults(history.pack, regions, memory, [], now)[0]?.fault.id ?? null;
}

function planItem(history: ExerciseHistory, memory: UserMemory, now: number): PlanItem {
  const { pack, logs, offLogs, lastWeightKg } = history;
  const { stepKg, repRange, sets } = pack.loading;
  const opening = openingFaultId(history, memory, now);
  const last = logs[logs.length - 1];
  let weightKg = lastWeightKg;
  let activationSet: PlanItem['activationSet'] = null;

  if (last?.outcome === 'off') {
    // Progression rule: the set went off target → reduce, or add an activation set.
    const adjust = pack.faults.find(({ id }) => id === opening)?.loadAdjust ?? { kind: 'none' as const };
    if (adjust.kind === 'reduce_percent' && lastWeightKg !== null) {
      weightKg = roundDownToStep(lastWeightKg * (1 - adjust.percent / 100), stepKg);
    } else if (adjust.kind === 'activation_set') {
      activationSet = { reps: adjust.reps, weightKg: lastWeightKg === null ? null : roundDownToStep(lastWeightKg * adjust.percent / 100, stepKg) };
    }
  } else {
    // Progression rule: every set on target with reps at the top of the range → one step up.
    const repped = logs.filter((log) => log.reps !== null);
    const clean = offLogs.length === 0 && repped.length > 0 && repped.every((log) => (log.reps ?? 0) >= repRange[1]);
    if (clean && lastWeightKg !== null) weightKg = Math.round((lastWeightKg + stepKg) * 100) / 100;
  }

  return { exerciseId: pack.id, sets, reps: [repRange[0], repRange[1]], weightKg, activationSet, openingFaultId: opening };
}

export function planFromSession(packs: readonly ExercisePack[], memory: UserMemory, area: AreaId, sessionId: string | null, now: number): SessionPlan {
  if (sessionId === null) return { area, items: [] };
  return { area, items: historyFor(packs, memory, sessionId).map((history) => planItem(history, memory, now)) };
}

export function speakPlan(packs: readonly ExercisePack[], plan: SessionPlan): SpokenLine[] {
  const say: SpokenLine[] = [line(brainLines.planIntro)];
  for (const item of plan.items) {
    const pack = packs.find(({ id }) => id === item.exerciseId);
    if (!pack) continue;
    const exercise = pack.name;
    if (item.activationSet) {
      say.push(item.activationSet.weightKg === null
        ? fill('activationSetNoWeight', { reps: item.activationSet.reps })
        : fill('activationSet', { reps: item.activationSet.reps, weight: item.activationSet.weightKg }));
    }
    say.push(item.weightKg === null
      ? fill('planItemNoWeight', { exercise, sets: item.sets, low: item.reps[0], high: item.reps[1] })
      : fill('planItem', { exercise, sets: item.sets, low: item.reps[0], high: item.reps[1], weight: item.weightKg }));
  }
  return say;
}

export interface Briefing {
  readonly say: readonly SpokenLine[];
  readonly exerciseId: string | null;
  readonly faultId: string | null;
  readonly plan: SessionPlan | null;
}

/** Opening lines for `start_session`: where it went off last time, the fix to open with, a lighter first set. */
export function brief(packs: readonly ExercisePack[], memory: UserMemory, area: AreaId, sessionId: string, now: number): Briefing {
  const areaName = bodyAreas[area].name;
  const none: Briefing = { say: [fill('briefingNone', { area: areaName })], exerciseId: null, faultId: null, plan: null };
  const last = lastAreaSession(memory, area, sessionId);
  if (!last) return none;

  const histories = historyFor(packs, memory, last.id);
  const plan: SessionPlan = { area, items: histories.map((history) => planItem(history, memory, now)) };
  const focus = histories.find((h) => h.offLogs.length > 0) ?? histories.find((h) => memory.helpfulFix[h.pack.id]);
  if (!focus) return { ...none, plan };

  const item = plan.items.find(({ exerciseId }) => exerciseId === focus.pack.id);
  const fault = focus.pack.faults.find(({ id }) => id === item?.openingFaultId) ?? null;
  const say: SpokenLine[] = [];
  const region = mostCommonRegion(focus.offLogs);
  if (region) say.push(fill('briefingOff', { area: areaName.toLowerCase(), exercise: focus.pack.name.toLowerCase(), region: regionPhrase(region) }));
  if (fault) {
    say.push(line(memory.helpfulFix[focus.pack.id]?.faultId === fault.id ? brainLines.lastTimeWorked : brainLines.openWithFix));
    say.push(line(fault.fix.focus), line(fault.fix.analogy));
  }
  if (focus.offLogs.length > 0) {
    if (item?.activationSet) {
      say.push(item.activationSet.weightKg === null
        ? fill('activationSetNoWeight', { reps: item.activationSet.reps })
        : fill('activationSet', { reps: item.activationSet.reps, weight: item.activationSet.weightKg }));
    } else if (focus.lastWeightKg !== null) {
      const lighter = item?.weightKg !== null && item?.weightKg !== undefined && item.weightKg < focus.lastWeightKg
        ? item.weightKg
        : roundDownToStep(focus.lastWeightKg - focus.pack.loading.stepKg, focus.pack.loading.stepKg);
      say.push(fill('lighterFirstSetKg', { weight: lighter }));
    } else {
      say.push(line(brainLines.lighterFirstSet));
    }
  }
  if (say.length === 0) return { ...none, plan };
  return { say, exerciseId: focus.pack.id, faultId: fault?.id ?? null, plan };
}
