import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lower chest, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const highToLowCableCrossover: ExercisePack = ExercisePackSchema.parse({
  id: 'high-to-low-cable-crossover',
  name: 'High-to-low cable crossover',
  spoken: ['high to low cable crossover', 'cable crossover', 'crossover', 'cable crossovers', 'high to low fly', 'high cable fly', 'high to low'],
  machine: 'Cable crossover station, pulleys set high',
  area: 'chest',
  targetRegions: ['chest.lower'],
  how: {
    movement: 'Sweep the handles down and together in front of your hips, then let them rise back up and out slowly.',
    position: [
      'Set both pulleys high and stand in the middle, one step forward.',
      'Lean forward slightly from the hips with your chest up.',
      'Keep a soft, fixed bend in your elbows.',
    ],
    mentalCue: 'Bring your hands down and together like closing a big book at your belt.',
  },
  faults: [
    {
      id: 'shoulders_roll_forward',
      name: 'Shoulders roll forward',
      feltRegions: ['shoulders.front'],
      prior: 0.55,
      probe: 'Do your shoulders round forward as the handles meet?',
      fix: {
        focus: 'Keep your chest proud and stop when your hands meet in front of your hips.',
        analogy: 'Like pushing a cart without hunching over it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'pulling_with_arms',
      name: 'Pulling with your arms',
      feltRegions: ['biceps', 'triceps', 'forearms'],
      prior: 0.45,
      probe: 'Are you bending and straightening your elbows to move the handles?',
      fix: {
        focus: 'Lock a soft elbow bend and squeeze your lower chest to bring the hands together.',
        analogy: 'Like hugging a big tree trunk.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Do you feel it in your neck or traps as the handles go back up?',
      fix: {
        focus: 'Keep your shoulders down and stop when your hands reach shoulder height.',
        analogy: 'Like keeping a long neck while you look down a well.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable isolateral standing fly', url: 'https://exrx.net/WeightExercises/PectoralSternal/CBStandingFly' }],
});
