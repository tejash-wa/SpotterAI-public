import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Forearms and grip, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const farmersCarry: ExercisePack = ExercisePackSchema.parse({
  id: 'farmers-carry',
  name: "Farmer's carry",
  spoken: ['farmers carry', 'farmer carry', 'farmers walk', 'farmer walk', 'dumbbell carry', 'carry'],
  machine: 'Two heavy dumbbells or kettlebells',
  area: 'arms',
  targetRegions: ['forearms'],
  how: {
    movement: 'Pick up the weights and walk with short, steady steps, counting each step as one rep, then put them down safely.',
    position: [
      'Squat down and lift the weights with a flat back, one in each hand.',
      'Stand tall with shoulders down and back, arms long at your sides.',
      'Squeeze the handles hard and look straight ahead.',
    ],
    mentalCue: 'Walk tall like you are carrying two full water buckets without spilling.',
  },
  faults: [
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.5,
      probe: 'Do you feel it most in your neck or traps?',
      fix: {
        focus: 'Pull your shoulders down and back, and let your arms hang long.',
        analogy: 'Like your arms are ropes and your hands are hooks.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'leaning_or_hunching',
      name: 'Leaning or hunching',
      feltRegions: ['lower_back'],
      prior: 0.5,
      probe: 'Are you leaning to one side or hunching forward as you walk?',
      fix: {
        focus: 'Stand tall, tighten your stomach and take shorter steps.',
        analogy: 'Like walking with a book balanced on your head.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'elbows_bend',
      name: 'Elbows bend',
      feltRegions: ['biceps'],
      prior: 0.3,
      probe: 'Are your elbows bending to hold the weights up?',
      fix: {
        focus: 'Let your arms hang straight and grip with your hands only.',
        analogy: 'Like carrying shopping bags, not lifting them.',
      },
      loadAdjust: { kind: 'none' },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [20, 30], sets: 3 },
  status: 'prototype',
  sources: [{ title: "ACE Exercise Library: Farmer's carry", url: 'https://www.acefitness.org/resources/everyone/exercise-library/359/farmer-s-carry/' }],
});
