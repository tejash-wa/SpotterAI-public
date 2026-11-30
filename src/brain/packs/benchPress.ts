import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Middle chest, voice-only. Prototype wording until a trainer reviews it.
export const benchPress: ExercisePack = ExercisePackSchema.parse({
  id: 'bench-press',
  name: 'Flat bench press',
  spoken: ['bench press', 'bench', 'flat bench', 'flat bench press', 'chest press', 'barbell press'],
  machine: 'Flat bench with barbell',
  area: 'chest',
  targetRegions: ['chest.middle'],
  how: {
    movement: 'Lower the bar slowly to the middle of your chest, then press it back up over your shoulders.',
    position: [
      'Lie with your eyes right under the bar and both feet flat on the floor.',
      'Hold the bar a little wider than your shoulders.',
      'Pull your shoulder blades back and down into the bench before you unrack.',
    ],
    mentalCue: 'Push yourself away from the bar, chest up, like the bench is the floor.',
  },
  faults: [
    {
      id: 'elbows_flare',
      name: 'Elbows flare straight out',
      feltRegions: ['shoulders.front'],
      prior: 0.55,
      probe: 'Do your elbows point straight out to the sides at the bottom?',
      fix: {
        focus: 'Tuck your elbows in a little as the bar comes down.',
        analogy: 'Your arms should make an arrow shape, not a T.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'shoulders_lift_off_bench',
      name: 'Shoulders lift off the bench',
      feltRegions: ['shoulders.front', 'triceps'],
      prior: 0.45,
      probe: 'At the top, do your shoulders come up off the bench?',
      fix: {
        focus: 'Keep your shoulder blades pinned to the bench and stop with arms straight.',
        analogy: 'Like keeping your back glued to a wall while you push.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [8, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ACE Exercise Library: Chest press (barbell)', url: 'https://www.acefitness.org/resources/everyone/exercise-library/5/chest-press/' }],
});
