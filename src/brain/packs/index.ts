import type { AreaId, ExercisePack, RegionId } from '../contract.ts';
import { backExtension } from './backExtension.ts';
import { benchPress } from './benchPress.ts';
import { birdDog } from './birdDog.ts';
import { cableLateralRaise } from './cableLateralRaise.ts';
import { declinePress } from './declinePress.ts';
import { dumbbellCurl } from './dumbbellCurl.ts';
import { dumbbellShoulderPress } from './dumbbellShoulderPress.ts';
import { facePull } from './facePull.ts';
import { farmersCarry } from './farmersCarry.ts';
import { frontRaise } from './frontRaise.ts';
import { hammerCurl } from './hammerCurl.ts';
import { highToLowCableCrossover } from './highToLowCableCrossover.ts';
import { inclinePress } from './inclinePress.ts';
import { lateralRaise } from './lateralRaise.ts';
import { latPulldown } from './latPulldown.ts';
import { lowToHighCableFly } from './lowToHighCableFly.ts';
import { overheadTricepsExtension } from './overheadTricepsExtension.ts';
import { reversePecDeck } from './reversePecDeck.ts';
import { seatedCableRow } from './seatedCableRow.ts';
import { seatedPecFly } from './seatedPecFly.ts';
import { tricepsPushdown } from './tricepsPushdown.ts';
import { wristCurl } from './wristCurl.ts';
import { cableCrunch } from './cableCrunch.ts';
import { cableGluteKickback } from './cableGluteKickback.ts';
import { gobletSquat } from './gobletSquat.ts';
import { hipThrust } from './hipThrust.ts';
import { legExtension } from './legExtension.ts';
import { legPress } from './legPress.ts';
import { lyingLegCurl } from './lyingLegCurl.ts';
import { plank } from './plank.ts';
import { romanianDeadlift } from './romanianDeadlift.ts';
import { seatedCalfRaise } from './seatedCalfRaise.ts';
import { standingCalfRaise } from './standingCalfRaise.ts';

// Registry of exercise packs (SPT-44). Order is the order lists show on screen.
export const exercisePacks: readonly ExercisePack[] = [
  seatedPecFly, benchPress, inclinePress, declinePress,
  latPulldown, seatedCableRow,
  // Upper body (SPT-50).
  lowToHighCableFly, highToLowCableCrossover,
  dumbbellShoulderPress, frontRaise, lateralRaise, cableLateralRaise, reversePecDeck, facePull,
  dumbbellCurl, hammerCurl, tricepsPushdown, overheadTricepsExtension, wristCurl, farmersCarry,
  backExtension, birdDog,
  // Lower body and core (SPT-53) go after this line.
  // Lower body and core (SPT-53). Keep at the end of the list.
  legPress, legExtension, gobletSquat,
  lyingLegCurl, romanianDeadlift,
  hipThrust, cableGluteKickback,
  standingCalfRaise, seatedCalfRaise,
  cableCrunch, plank,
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
