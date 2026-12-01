import { expect, test } from 'vitest';

import {
  areaIds, bodyAreas, bodyRegions, brainLines, brainThresholds, decide, demoMemory, emptyMemory,
  ExercisePackSchema, exercisePacks, movementSvgControls, exercisesForRegion, initialCoachState, regionIds, UserMemorySchema,
} from './index';

test('every region belongs to exactly one area and every area lists known regions', () => {
  for (const region of regionIds) {
    expect(areaIds.filter((area) => bodyAreas[area].regions.includes(region))).toHaveLength(1);
    expect(bodyRegions[region].id).toBe(region);
  }
});

test('packs validate, use known regions, and keep spoken fixes within the cue cap', () => {
  const ids = new Set<string>();
  for (const pack of exercisePacks) {
    expect(() => ExercisePackSchema.parse(pack)).not.toThrow();
    expect(ids.has(pack.id)).toBe(false);
    ids.add(pack.id);
    for (const fault of pack.faults) {
      const words = `${fault.fix.focus} ${fault.fix.analogy}`.split(/\s+/).length;
      expect(words).toBeLessThanOrEqual(brainThresholds.maxCueWords);
    }
  }
});

test('the middle chest lists the pec fly', () => {
  expect(exercisesForRegion('chest.middle').map(({ id }) => id)).toContain('seated-pec-fly');
});

test('demo and empty memory satisfy the memory schema', () => {
  expect(() => UserMemorySchema.parse(emptyMemory)).not.toThrow();
  expect(demoMemory(Date.UTC(2026, 11, 1)).sets.filter(({ outcome }) => outcome === 'off')).toHaveLength(2);
});

test('pain always stops the set, whatever the engine implementation', () => {
  const decision = decide({ type: 'utterance', text: 'shoulder mein dard ho raha hai' },
    { ...initialCoachState, phase: 'in_set', exerciseId: 'seated-pec-fly', setNumber: 1 }, emptyMemory, 0);
  expect(decision.action).toBe('pain_stop');
  expect(decision.say[0]?.text).toBe(brainLines.painStop);
  expect(decision.state.phase).toBe('stopped');
});

test('a pack with a movement SVG only uses mistake controls that SVG can draw', () => {
  for (const pack of exercisePacks) {
    if (pack.movementSvg === null) continue;
    const allowed: readonly string[] = movementSvgControls[pack.movementSvg];
    for (const fault of pack.faults) {
      if (fault.visual) expect(allowed, `${pack.id}/${fault.id}`).toContain(fault.visual.control);
    }
  }
});
