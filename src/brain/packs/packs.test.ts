import { expect, test } from 'vitest';

import { movementControlIds, type RegionId } from '../contract.ts';
import { exercisePacks, exercisesForRegion } from './index.ts';

const coveredRegions: readonly RegionId[] = ['chest.upper', 'chest.middle', 'chest.lower', 'lats', 'upper_back'];

test.each(coveredRegions)('%s lists at least one exercise', (region) => {
  expect(exercisesForRegion(region).length).toBeGreaterThan(0);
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
