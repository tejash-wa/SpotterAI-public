import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Upper chest, voice-only. Prototype wording until a trainer reviews it.
export const inclinePress: ExercisePack = ExercisePackSchema.parse({
  id: 'incline-press',
  name: 'Incline press',
  spoken: ['incline press', 'incline bench', 'incline bench press', 'incline dumbbell press', 'incline'],
  machine: 'Incline bench with dumbbells or barbell',
  area: 'chest',
  targetRegions: ['chest.upper'],
  how: {
    movement: 'Lower the weight slowly to your upper chest, just below the collarbone, then press it back up.',
    position: [
      'Set the bench low, about two notches up, not steep like a chair.',
      'Sit back with your head, upper back and hips on the bench and feet flat.',
      'Pull your shoulder blades back and down before you start.',
    ],
    mentalCue: 'Think of pushing the weight up toward the ceiling with your collarbone area.',
  },
  faults: [
    {
      id: 'bench_too_steep',
      name: 'Bench set too steep',
      feltRegions: ['shoulders.front'],
      prior: 0.55,
      probe: 'Is the bench set high, almost like sitting up in a chair?',
      fix: {
        focus: 'Drop the bench to a low angle, about two notches up.',
        analogy: 'Like a gentle ramp, not a staircase.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'elbows_flare',
      name: 'Elbows flare straight out',
      feltRegions: ['shoulders.front', 'triceps'],
      prior: 0.45,
      probe: 'Do your elbows point straight out to the sides at the bottom?',
      fix: {
        focus: 'Tuck your elbows in a little and lower to your upper chest.',
        analogy: 'Your arms should make an arrow shape, not a T.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [8, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ACE Exercise Library: Incline chest press', url: 'https://www.acefitness.org/resources/everyone/exercise-library/25/incline-chest-press/' }],
});
