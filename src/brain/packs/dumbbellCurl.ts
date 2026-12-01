import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Biceps, with the biceps_curl movement SVG (SPT-50). Prototype wording until a trainer
// reviews it.
export const dumbbellCurl: ExercisePack = ExercisePackSchema.parse({
  id: 'dumbbell-curl',
  name: 'Dumbbell curl',
  spoken: ['dumbbell curl', 'bicep curl', 'biceps curl', 'curl', 'curls', 'db curl', 'alternate curl'],
  machine: 'Dumbbells',
  area: 'arms',
  targetRegions: ['biceps'],
  how: {
    movement: 'Bend your elbows to curl the dumbbells up toward your shoulders, then lower them slowly until your arms are straight.',
    position: [
      'Stand tall with feet hip-width apart and knees soft.',
      'Hold the dumbbells at your sides, palms facing forward.',
      'Keep your elbows pinned to your sides the whole time.',
    ],
    mentalCue: 'Your elbow is a door hinge; only your forearm swings.',
  },
  faults: [
    {
      id: 'body_swings',
      name: 'Swinging the weight up',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'Are you rocking your body back to get the weight up?',
      fix: {
        focus: 'Stand still, go lighter and curl slowly with only your arms moving.',
        analogy: 'Like standing with your back against a wall.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
      visual: { control: 'momentum_swing', pressureMovesTo: ['lower_back', 'shoulders.front'] },
    },
    {
      id: 'elbows_drift_forward',
      name: 'Elbows drift forward',
      feltRegions: ['shoulders.front'],
      prior: 0.5,
      probe: 'Do your elbows move forward as the dumbbells come up?',
      fix: {
        focus: 'Keep your elbows glued to your sides and stop just before they move.',
        analogy: 'Like holding a newspaper under each arm.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'elbows_forward', pressureMovesTo: ['shoulders.front'] },
    },
    {
      id: 'wrists_curl_in',
      name: 'Wrists bend in',
      feltRegions: ['forearms'],
      prior: 0.4,
      probe: 'Do your wrists bend or curl in as you lift?',
      fix: {
        focus: 'Keep your wrists straight and hold the dumbbell a little looser.',
        analogy: 'Like carrying a full glass of chai without spilling.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'wrists_bend', pressureMovesTo: ['forearms'] },
    },
  ],
  movementSvg: 'biceps_curl',
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ExRx: Dumbbell alternating curl', url: 'https://exrx.net/WeightExercises/Biceps/DBCurl' },
    { title: 'ACE Exercise Library: Bicep curl', url: 'https://www.acefitness.org/resources/everyone/exercise-library/70/bicep-curl/' },
  ],
});
