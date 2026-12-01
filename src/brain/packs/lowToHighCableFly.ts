import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Upper chest, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const lowToHighCableFly: ExercisePack = ExercisePackSchema.parse({
  id: 'low-to-high-cable-fly',
  name: 'Low-to-high cable fly',
  spoken: ['low to high cable fly', 'low to high fly', 'low cable fly', 'upward cable fly', 'incline cable fly', 'low to high'],
  machine: 'Cable crossover station, pulleys set low',
  area: 'chest',
  targetRegions: ['chest.upper'],
  how: {
    movement: 'Sweep the handles up and together in front of your upper chest, then let them go back down and out slowly.',
    position: [
      'Set both pulleys at the lowest point and stand in the middle, one step forward.',
      'Hold the handles with palms facing forward and a soft bend in your elbows.',
      'Stand tall with chest up and shoulders down.',
    ],
    mentalCue: 'Scoop your arms up toward your chin, like lifting a big bowl.',
  },
  faults: [
    {
      id: 'shoulders_roll_forward',
      name: 'Shoulders roll forward',
      feltRegions: ['shoulders.front'],
      prior: 0.55,
      probe: 'Do your shoulders round forward as the handles meet?',
      fix: {
        focus: 'Keep your chest up and stop when the handles meet at chin height.',
        analogy: 'Like holding a tray up, not hugging it in.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'curling_up',
      name: 'Curling the handles up',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.45,
      probe: 'Do your elbows bend more as you lift the handles?',
      fix: {
        focus: 'Keep the same soft elbow bend and lift with your chest.',
        analogy: 'Like your arms are two wings, not two curling arms.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Do you feel it in your neck or traps as you lift?',
      fix: {
        focus: 'Keep your shoulders down and stop at chin height, not above.',
        analogy: 'Like keeping your ears far away from your shoulders.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 15], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ExRx: Cable isolateral incline fly', url: 'https://exrx.net/WeightExercises/PectoralClavicular/CBInclineFly' },
    { title: 'ExRx: Cable isolateral standing fly', url: 'https://exrx.net/WeightExercises/PectoralSternal/CBStandingFly' },
  ],
});
