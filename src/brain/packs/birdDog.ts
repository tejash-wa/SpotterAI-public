import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lower back, bodyweight and voice-only (SPT-50). Prototype wording until a trainer
// reviews it.
export const birdDog: ExercisePack = ExercisePackSchema.parse({
  id: 'bird-dog',
  name: 'Bird dog',
  spoken: ['bird dog', 'bird dogs', 'birddog', 'opposite arm leg raise'],
  machine: 'Floor mat, bodyweight',
  area: 'back',
  targetRegions: ['lower_back'],
  how: {
    movement: 'Reach one arm forward and the opposite leg back until both line up with your body, hold, then switch sides.',
    position: [
      'Kneel on all fours, hands under shoulders and knees under hips.',
      'Keep your back flat like a table and your stomach tight.',
      'Look at the floor just in front of your hands.',
    ],
    mentalCue: 'Grow long from fingertips to heel, with your hips staying level.',
  },
  faults: [
    {
      id: 'leg_too_high',
      name: 'Kicking the leg too high',
      feltRegions: ['hamstrings', 'glutes'],
      prior: 0.5,
      probe: 'Does your foot go higher than your hips?',
      fix: {
        focus: 'Reach your heel back, not up, and stop at hip height.',
        analogy: 'Like pushing a door shut behind you with your heel.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'sinking_into_shoulder',
      name: 'Sinking into the shoulder',
      feltRegions: ['shoulders.front', 'triceps'],
      prior: 0.45,
      probe: 'Does your chest sink toward the floor over your support hand?',
      fix: {
        focus: 'Push the floor away with your support hand and keep your shoulders level.',
        analogy: 'Like a table holding steady when one leg is lifted.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'neck_drops',
      name: 'Head drops or lifts',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Do you feel it in your neck as you hold?',
      fix: {
        focus: 'Keep your head in line with your back, eyes just past your hands.',
        analogy: 'Like your spine is a straight broomstick, head included.',
      },
      loadAdjust: { kind: 'none' },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 1, repRange: [8, 10], sets: 2 },
  status: 'prototype',
  sources: [
    { title: 'ACE Exercise Library: Bird dog', url: 'https://www.acefitness.org/resources/everyone/exercise-library/14/bird-dog/' },
    { title: 'ExRx: Bird dog', url: 'https://exrx.net/WeightExercises/ErectorSpinae/BWBirdDog' },
  ],
});
