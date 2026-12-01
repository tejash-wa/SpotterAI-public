import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Hamstrings, lying leg curl (SPT-53). Prototype wording until a trainer reviews it.
export const lyingLegCurl: ExercisePack = ExercisePackSchema.parse({
  id: 'lying-leg-curl',
  name: 'Lying leg curl',
  spoken: ['leg curl', 'leg curls', 'lying leg curl', 'seated leg curl', 'hamstring curl', 'ham curl'],
  machine: 'Lying leg curl machine',
  area: 'legs',
  targetRegions: ['hamstrings'],
  how: {
    movement: 'Bend your knees to pull the pad toward your bottom, then lower it slowly until your legs are almost straight.',
    position: [
      'Lie face down with your knees just off the edge of the bench.',
      'Put the pad just above your heels.',
      'Hold the handles and press your hips into the bench.',
    ],
    mentalCue: 'Pull your heels toward your bottom using the back of your thighs.',
  },
  faults: [
    {
      id: 'hips_lift_off_bench',
      name: 'Hips lift off the bench',
      feltRegions: ['lower_back', 'glutes'],
      prior: 0.6,
      probe: 'Does your bottom rise up as you curl the pad?',
      fix: {
        focus: 'Press your hips into the pad and curl only with your knees.',
        analogy: 'Like lying flat on a mattress while kicking your heels back.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'hips_lift_off', pressureMovesTo: ['lower_back', 'glutes'] },
    },
    {
      id: 'swinging_the_pad',
      name: 'Swinging the pad up',
      feltRegions: ['calves', 'lower_back'],
      prior: 0.45,
      probe: 'Are you jerking the pad up and letting it drop?',
      fix: {
        focus: 'Curl for two counts, squeeze, then lower for three counts.',
        analogy: 'Like closing a heavy door gently, not slamming it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'momentum_swing', pressureMovesTo: ['calves', 'lower_back'] },
    },
  ],
  movementSvg: 'leg_curl',
  loading: { unit: 'kg', stepKg: 5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ExRx: Lever lying leg curl', url: 'https://exrx.net/WeightExercises/Hamstrings/LVLyingLegCurl' },
    { title: 'ExRx: Lever seated leg curl', url: 'https://exrx.net/WeightExercises/Hamstrings/LVSeatedLegCurl' },
  ],
});
