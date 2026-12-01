import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Abs, voice-only (SPT-53). Prototype wording until a trainer reviews it.
export const cableCrunch: ExercisePack = ExercisePackSchema.parse({
  id: 'cable-crunch',
  name: 'Cable crunch',
  spoken: ['cable crunch', 'cable crunches', 'kneeling crunch', 'rope crunch', 'crunch', 'crunches'],
  machine: 'Cable machine with rope',
  area: 'core',
  targetRegions: ['abs'],
  how: {
    movement: 'Curl your chest down toward your knees by rounding your spine, then uncurl slowly.',
    position: [
      'Kneel facing the cable with the rope at a high pulley.',
      'Hold the rope beside your head.',
      'Keep your hips still above your knees.',
    ],
    mentalCue: 'Bring your ribs toward your belly button, like rolling up a mat.',
  },
  faults: [
    {
      id: 'pulling_with_arms',
      name: 'Pulling with your arms',
      feltRegions: ['biceps', 'lats', 'shoulders.front'],
      prior: 0.55,
      probe: 'Are your arms pulling the rope down?',
      fix: {
        focus: 'Lock your hands by your head and move only your ribs down.',
        analogy: 'Like your arms are glued to your ears.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'sitting_back',
      name: 'Sitting back on your heels',
      feltRegions: ['quads', 'lower_back'],
      prior: 0.45,
      probe: 'Do your hips move back toward your heels as you crunch?',
      fix: {
        focus: 'Keep your hips high and still; curl only your upper body.',
        analogy: 'Like nodding with your whole chest, not sitting down.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable kneeling crunch', url: 'https://exrx.net/WeightExercises/RectusAbdominis/CBKneelingCrunch' }],
});
