import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Triceps, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const overheadTricepsExtension: ExercisePack = ExercisePackSchema.parse({
  id: 'overhead-triceps-extension',
  name: 'Overhead triceps extension',
  spoken: ['overhead triceps extension', 'overhead tricep extension', 'overhead extension', 'triceps extension', 'tricep extension', 'french press'],
  machine: 'One dumbbell and an upright bench',
  area: 'arms',
  targetRegions: ['triceps'],
  how: {
    movement: 'Lower the dumbbell behind your head by bending your elbows, then straighten your arms to lift it back up.',
    position: [
      'Sit tall on an upright bench with your back against the pad.',
      'Hold one dumbbell overhead with both hands under the top plate.',
      'Point your elbows forward, close to your head.',
    ],
    mentalCue: 'Your upper arms stay still like poles; only your forearms move.',
  },
  faults: [
    {
      id: 'elbows_flare',
      name: 'Elbows flare out',
      feltRegions: ['shoulders.front', 'shoulders.side'],
      prior: 0.55,
      probe: 'Do your elbows spread out wide as you lower the weight?',
      fix: {
        focus: 'Keep your elbows pointing forward and close to your head.',
        analogy: 'Like your elbows are wearing a tight headband.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'back_arches',
      name: 'Lower back arches',
      feltRegions: ['lower_back'],
      prior: 0.45,
      probe: 'Does your lower back arch away from the pad as you lift?',
      fix: {
        focus: 'Pull your ribs down and keep your back flat on the pad.',
        analogy: 'Like zipping up a tight jacket.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Do you feel it in your neck or traps more than your arms?',
      fix: {
        focus: 'Go lighter and keep your shoulders still while your elbows bend.',
        analogy: 'Like a crane: the tower stays still, only the arm moves.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Dumbbell triceps extension', url: 'https://exrx.net/WeightExercises/Triceps/DBTriExt' }],
});
