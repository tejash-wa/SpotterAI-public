import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Forearms, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const wristCurl: ExercisePack = ExercisePackSchema.parse({
  id: 'wrist-curl',
  name: 'Wrist curl',
  spoken: ['wrist curl', 'wrist curls', 'forearm curl', 'seated wrist curl'],
  machine: 'Dumbbells or a light barbell and a flat bench',
  area: 'arms',
  targetRegions: ['forearms'],
  how: {
    movement: 'Let the weight roll down toward your fingers, then curl your wrists up as high as they go.',
    position: [
      'Sit on the end of a bench with your forearms resting on your thighs.',
      'Let your wrists hang just past your knees, palms facing up.',
      'Keep your forearms flat and still on your thighs.',
    ],
    mentalCue: 'Only your wrists move, like waving with your hands.',
  },
  faults: [
    {
      id: 'forearms_lift',
      name: 'Forearms lift off your thighs',
      feltRegions: ['biceps', 'shoulders.front'],
      prior: 0.55,
      probe: 'Do your forearms lift off your thighs as you curl?',
      fix: {
        focus: 'Keep your forearms pressed on your thighs and use a lighter weight.',
        analogy: 'Like your forearms are taped down; only the hands move.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'body_rocks',
      name: 'Rocking your body',
      feltRegions: ['lower_back'],
      prior: 0.4,
      probe: 'Are you rocking your body forward and back to move the weight?',
      fix: {
        focus: 'Sit still and tall; go lighter so the wrists do the work.',
        analogy: 'Like sitting still for a passport photo.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 1, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ExRx: Dumbbell wrist curl', url: 'https://exrx.net/WeightExercises/WristFlexors/DBWristCurl' },
    { title: 'ExRx: Barbell wrist curl', url: 'https://exrx.net/WeightExercises/WristFlexors/BBWristCurl' },
  ],
});
