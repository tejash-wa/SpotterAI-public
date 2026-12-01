import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Front of shoulder, with the shoulder_press movement SVG (SPT-50). Prototype wording
// until a trainer reviews it.
export const dumbbellShoulderPress: ExercisePack = ExercisePackSchema.parse({
  id: 'dumbbell-shoulder-press',
  name: 'Dumbbell shoulder press',
  spoken: ['shoulder press', 'dumbbell shoulder press', 'overhead press', 'db press', 'military press', 'seated shoulder press'],
  machine: 'Dumbbells and an upright bench',
  area: 'shoulders',
  targetRegions: ['shoulders.front'],
  how: {
    movement: 'Press the dumbbells up from ear level until your arms are straight overhead, then lower them slowly back to ear level.',
    position: [
      'Set the bench upright and sit with your back flat against it.',
      'Start with the dumbbells at ear height, elbows a little in front of your body.',
      'Keep both feet flat on the floor and your ribs down.',
    ],
    mentalCue: 'Push the ceiling away with your shoulders, not your back.',
  },
  faults: [
    {
      id: 'back_arches',
      name: 'Lower back arches off the bench',
      feltRegions: ['lower_back'],
      prior: 0.55,
      probe: 'Does your lower back lift off the bench as you press up?',
      fix: {
        focus: 'Keep your back flat on the pad and your ribs down as you press.',
        analogy: 'Like sitting straight in a car seat.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'lower_back_arches', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug to your ears',
      feltRegions: ['upper_back'],
      prior: 0.5,
      probe: 'Do your shoulders creep up toward your ears at the top?',
      fix: {
        focus: 'Keep your shoulders low and your neck long while you press.',
        analogy: 'Like keeping your ears far away from your shoulders.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'shrug_shoulders', pressureMovesTo: ['upper_back'] },
    },
    {
      id: 'half_reps',
      name: 'Only pressing the top half',
      feltRegions: ['triceps'],
      prior: 0.4,
      probe: 'Do the dumbbells stop well above your ears on the way down?',
      fix: {
        focus: 'Lower the dumbbells all the way to ear level before each press.',
        analogy: 'Like lifting a box from the floor, not from halfway up.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'partial_range', pressureMovesTo: ['triceps'] },
    },
  ],
  movementSvg: 'shoulder_press',
  loading: { unit: 'kg', stepKg: 2.5, repRange: [8, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Dumbbell shoulder press', url: 'https://exrx.net/WeightExercises/DeltoidAnterior/DBShoulderPress' }],
});
