import { expect, test } from 'vitest';

import { bodyAreas } from '../regions.ts';
import { movementControlIds, movementSvgControls, type RegionId } from '../contract.ts';
import { createParser } from '../parser.ts';
import { exercisePacks, exercisesForRegion } from './index.ts';

const coveredRegions: readonly RegionId[] = ['chest.upper', 'chest.middle', 'chest.lower', 'lats', 'upper_back'];

test.each(coveredRegions)('%s lists at least one exercise', (region) => {
  expect(exercisesForRegion(region).length).toBeGreaterThan(0);
});

// SPT-50: every upper-body sub-region lists at least two exercises, so none says "Coming soon".
const upperBodyRegions: readonly RegionId[] = (['chest', 'shoulders', 'arms', 'back'] as const)
  .flatMap((area) => bodyAreas[area].regions);

test.each(upperBodyRegions)('%s lists at least two exercises', (region) => {
  expect(exercisesForRegion(region).length).toBeGreaterThanOrEqual(2);
});

test('every upper-body pack added in SPT-50 has two to four faults', () => {
  // The seed pec fly keeps its five SPT-44 faults.
  for (const pack of exercisePacks.filter(({ id }) => id !== 'seated-pec-fly')) {
    expect(pack.faults.length, pack.id).toBeGreaterThanOrEqual(2);
    expect(pack.faults.length, pack.id).toBeLessThanOrEqual(4);
  }
});

const lowerAndCoreRegions: readonly RegionId[] = ['quads', 'hamstrings', 'glutes', 'calves', 'abs'];

test.each(lowerAndCoreRegions)('%s lists at least two exercises (SPT-53)', (region) => {
  expect(exercisesForRegion(region).length).toBeGreaterThanOrEqual(2);
});

test('lower-body and core packs have two to four faults each', () => {
  for (const pack of exercisePacks.filter(({ area }) => area === 'legs' || area === 'core')) {
    expect(pack.faults.length, pack.id).toBeGreaterThanOrEqual(2);
    expect(pack.faults.length, pack.id).toBeLessThanOrEqual(4);
  }
});

test('the SPT-50 movement SVGs are wired to their packs with drawable controls', () => {
  const expected: Record<string, keyof typeof movementSvgControls> = {
    'dumbbell-shoulder-press': 'shoulder_press', 'lateral-raise': 'lateral_raise', 'dumbbell-curl': 'biceps_curl',
    'triceps-pushdown': 'triceps_pushdown', 'lat-pulldown': 'lat_pulldown', 'seated-cable-row': 'seated_row',
    'bench-press': 'bench_press',
  };
  for (const [id, svg] of Object.entries(expected)) {
    const pack = exercisePacks.find((candidate) => candidate.id === id);
    expect(pack?.movementSvg, id).toBe(svg);
    const allowed: readonly string[] = movementSvgControls[svg];
    for (const fault of pack?.faults ?? []) expect(allowed, `${id}/${fault.id}`).toContain(fault.visual?.control);
  }
});

test('no fault is felt in the region the exercise is meant to train', () => {
  for (const pack of exercisePacks) {
    for (const fault of pack.faults) {
      const overlap = fault.feltRegions.filter((region) => pack.targetRegions.includes(region));
      expect(overlap, `${pack.id}/${fault.id}`).toEqual([]);
    }
  }
});

test('fault ids are unique per pack and every pack is a sourced prototype', () => {
  for (const pack of exercisePacks) {
    expect(new Set(pack.faults.map(({ id }) => id)).size).toBe(pack.faults.length);
    expect(pack.status).toBe('prototype');
    expect(pack.sources.length).toBeGreaterThan(0);
  }
});

test('only packs with a movement SVG carry visual controls', () => {
  for (const pack of exercisePacks) {
    for (const fault of pack.faults) {
      if (pack.movementSvg === null) expect(fault.visual, `${pack.id}/${fault.id}`).toBeUndefined();
      else {
        expect(fault.visual, `${pack.id}/${fault.id}`).toBeDefined();
        expect(movementControlIds).toContain(fault.visual?.control);
      }
    }
  }
});

test('the seated pec fly keeps its seed fault ids and covers the SPT-44 faults', () => {
  const pecFly = exercisePacks.find(({ id }) => id === 'seated-pec-fly');
  expect(pecFly?.faults.map(({ id }) => id)).toEqual([
    'shoulders_roll_forward', 'elbows_behind_body', 'elbows_drop', 'pushing_with_hands', 'seat_height_off',
  ]);
});

test.each([
  ['doing leg press, feel it in my lower back', 'leg-press', ['lower_back']],
  ['seated calf raise feeling it in my thigh', 'seated-calf-raise', ['quads']],
  ['calf raise', 'standing-calf-raise', []],
  ['rdl, feel it in my lower back not hamstrings', 'romanian-deadlift', ['lower_back', 'hamstrings']],
  ['hip thrust feeling it in my hamstring', 'hip-thrust', ['hamstrings']],
  ['cable crunch, my arms are doing it', 'cable-crunch', ['biceps']],
  ['squats', 'goblet-squat', []],
] as const)('"%s" selects %s and keeps the felt regions', (text, exerciseId, regions) => {
  const parsed = createParser(exercisePacks)(text, 'in_set');
  expect(parsed.exerciseId).toBe(exerciseId);
  expect(parsed.feltRegions).toEqual(regions);
});
