import type { MuscleId } from './exerciseDiscovery';

export type BodyView = 'front' | 'back';
export type BodyLateralSide = 'left' | 'right' | 'center';

export interface FeltRegion {
  readonly muscle: MuscleId;
  readonly side: BodyLateralSide;
  readonly view: BodyView;
}

export interface BodyRegionConcern {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly target: MuscleId;
  readonly feltRegions: readonly FeltRegion[];
}

export function concernForExercise(exercise: {
  readonly id: string;
  readonly name: string;
  readonly target: MuscleId;
}): BodyRegionConcern {
  return { exerciseId: exercise.id, exerciseName: exercise.name, target: exercise.target, feltRegions: [] };
}

export function sameFeltRegion(a: FeltRegion, b: FeltRegion): boolean {
  return a.muscle === b.muscle && a.side === b.side && a.view === b.view;
}

export function toggleFeltRegion(regions: readonly FeltRegion[], region: FeltRegion): FeltRegion[] {
  return regions.some((item) => sameFeltRegion(item, region))
    ? regions.filter((item) => !sameFeltRegion(item, region))
    : [...regions, region];
}

const regionNames: Record<MuscleId, string> = {
  chest: 'chest', shoulders: 'shoulder', biceps: 'biceps', triceps: 'triceps',
  lats: 'upper back', quads: 'quad', hamstrings: 'hamstring', glutes: 'glutes', calves: 'calf', lower_back: 'lower back',
};

export function labelFeltRegion(region: FeltRegion): string {
  const side = region.side === 'center' ? '' : `${region.side.charAt(0).toUpperCase()}${region.side.slice(1)} `;
  return `${side}${regionNames[region.muscle]} (${region.view})`;
}
