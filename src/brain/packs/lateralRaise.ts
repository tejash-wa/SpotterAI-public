import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Side of shoulder, with the lateral_raise movement SVG (SPT-50). Prototype wording
// until a trainer reviews it.
export const lateralRaise: ExercisePack = ExercisePackSchema.parse({
  id: 'lateral-raise',
  name: 'Dumbbell lateral raise',
  spoken: ['lateral raise', 'side raise', 'side lateral', 'side lateral raise', 'dumbbell lateral raise', 'laterals'],
  machine: 'Dumbbells',
  area: 'shoulders',
  targetRegions: ['shoulders.side'],
  how: {
    movement: 'Lift the dumbbells out to your sides up to shoulder height, then lower them slowly.',
    position: [
      'Stand tall with feet hip-width apart and a slight lean forward.',
      'Hold the dumbbells at your sides with a soft bend in your elbows.',
      'Keep your shoulders down, away from your ears.',
    ],
    mentalCue: 'Push the dumbbells out to the walls, not up to the ceiling.',
  },
  faults: [
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug to your ears',
      feltRegions: ['upper_back'],
      prior: 0.6,
      probe: 'Do your shoulders rise toward your ears as you lift?',
      fix: {
        focus: 'Keep your shoulders down and stop when your arms reach shoulder height.',
        analogy: 'Like carrying two shopping bags out wide with a long neck.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'shrug_shoulders', pressureMovesTo: ['upper_back'] },
    },
    {
      id: 'body_swings',
      name: 'Swinging the weight up',
      feltRegions: ['lower_back'],
      prior: 0.5,
      probe: 'Are you bouncing your body to throw the weight up?',
      fix: {
        focus: 'Stand still and lift slower with lighter dumbbells.',
        analogy: 'Like raising your arms smoothly, not flapping like a bird.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
      visual: { control: 'momentum_swing', pressureMovesTo: ['lower_back', 'upper_back'] },
    },
    {
      id: 'hands_lead',
      name: 'Hands lead the lift',
      feltRegions: ['shoulders.front', 'forearms'],
      prior: 0.4,
      probe: 'Are your hands higher than your elbows at the top?',
      fix: {
        focus: 'Lead with your elbows and keep your hands a little below them.',
        analogy: 'Like your elbows lift and your hands just hang on.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'wrists_bend', pressureMovesTo: ['shoulders.front', 'forearms'] },
    },
  ],
  movementSvg: 'lateral_raise',
  loading: { unit: 'kg', stepKg: 1, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Dumbbell lateral raise', url: 'https://exrx.net/WeightExercises/DeltoidLateral/DBLateralRaise' }],
});
