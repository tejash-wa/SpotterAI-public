import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Biceps and forearms, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const hammerCurl: ExercisePack = ExercisePackSchema.parse({
  id: 'hammer-curl',
  name: 'Hammer curl',
  spoken: ['hammer curl', 'hammer curls', 'hammer', 'neutral grip curl', 'dumbbell hammer curl'],
  machine: 'Dumbbells',
  area: 'arms',
  targetRegions: ['biceps', 'forearms'],
  how: {
    movement: 'Curl the dumbbells up with thumbs pointing up, then lower them slowly until your arms are straight.',
    position: [
      'Stand tall with feet hip-width apart.',
      'Hold the dumbbells at your sides, palms facing your legs.',
      'Keep your elbows pinned to your sides.',
    ],
    mentalCue: 'Lift like you are hammering a nail upward, thumbs leading.',
  },
  faults: [
    {
      id: 'body_swings',
      name: 'Swinging the weight up',
      feltRegions: ['lower_back'],
      prior: 0.55,
      probe: 'Are you rocking your body back to get the weight up?',
      fix: {
        focus: 'Stand still, go lighter and curl slowly with only your arms moving.',
        analogy: 'Like standing with your back against a wall.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'elbows_drift_forward',
      name: 'Elbows drift forward',
      feltRegions: ['shoulders.front'],
      prior: 0.45,
      probe: 'Do your elbows move forward as the dumbbells come up?',
      fix: {
        focus: 'Keep your elbows glued to your sides the whole rep.',
        analogy: 'Like holding a newspaper under each arm.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Do your shoulders lift toward your ears as you curl?',
      fix: {
        focus: 'Drop your shoulders and let only your forearms move.',
        analogy: 'Like your shoulders are resting on a shelf.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ACE Exercise Library: Hammer curl', url: 'https://www.acefitness.org/resources/everyone/exercise-library/10/hammer-curl/' },
    { title: 'ExRx: Dumbbell alternating hammer curl', url: 'https://exrx.net/WeightExercises/Brachioradialis/DBHammerCurl' },
  ],
});
