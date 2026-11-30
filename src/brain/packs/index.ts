import type { AreaId, ExercisePack, RegionId } from '../contract.ts';
import { benchPress } from './benchPress.ts';
import { declinePress } from './declinePress.ts';
import { inclinePress } from './inclinePress.ts';
import { latPulldown } from './latPulldown.ts';
import { seatedCableRow } from './seatedCableRow.ts';
import { seatedPecFly } from './seatedPecFly.ts';

// Registry of exercise packs (SPT-44). Order is the order lists show on screen.
export const exercisePacks: readonly ExercisePack[] = [
  seatedPecFly, benchPress, inclinePress, declinePress,
  latPulldown, seatedCableRow,
];

export function packById(id: string): ExercisePack | null {
  return exercisePacks.find((pack) => pack.id === id) ?? null;
}

/** Exercises to list when the user taps a sub-region on the figure. */
export function exercisesForRegion(region: RegionId): readonly ExercisePack[] {
  return exercisePacks.filter((pack) => pack.targetRegions.includes(region));
}

export function exercisesForArea(area: AreaId): readonly ExercisePack[] {
  return exercisePacks.filter((pack) => pack.area === area);
}
