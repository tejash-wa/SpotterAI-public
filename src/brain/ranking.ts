import type { ExercisePack, Fault, FaultBelief, RegionId, UserMemory } from './contract.ts';

// Fault ranking (SPT-43): pack prior × the user's own history, faded by recency.

/** A belief this old counts half as much as a fresh one. */
export const beliefHalfLifeMs = 28 * 24 * 60 * 60 * 1000;

export interface RankedFault {
  readonly fault: Fault;
  readonly score: number;
  /** The user confirmed this fault before (and has not ruled it out more often). */
  readonly confirmedBefore: boolean;
}

export function beliefOf(memory: UserMemory, exerciseId: string, faultId: string): FaultBelief | null {
  return memory.faultBeliefs[exerciseId]?.[faultId] ?? null;
}

function recency(belief: FaultBelief, now: number): number {
  const age = Math.max(0, now - belief.lastAt);
  return 0.5 ** (age / beliefHalfLifeMs);
}

/**
 * Faults whose felt regions overlap the report, best first. Score is
 * `prior × (1 + confirmed·r) / (1 + ruledOut·r)` with r the recency weight.
 * Faults in `skip` (ruled out this report) are left out. Ties keep pack order.
 */
export function rankFaults(
  pack: ExercisePack, regions: readonly RegionId[], memory: UserMemory, skip: readonly string[], now: number,
): RankedFault[] {
  const ranked: RankedFault[] = [];
  for (const fault of pack.faults) {
    if (skip.includes(fault.id)) continue;
    if (regions.length > 0 && !fault.feltRegions.some((region) => regions.includes(region))) continue;
    const belief = beliefOf(memory, pack.id, fault.id);
    const r = belief ? recency(belief, now) : 0;
    const score = fault.prior * (1 + (belief?.confirmed ?? 0) * r) / (1 + (belief?.ruledOut ?? 0) * r);
    const confirmedBefore = !!belief && belief.confirmed > 0 && belief.confirmed >= belief.ruledOut;
    ranked.push({ fault, score, confirmedBefore });
  }
  // Array.prototype.sort is stable, so equal scores keep pack order.
  return ranked.sort((a, b) => b.score - a.score);
}
