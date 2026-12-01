import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Quads, leg extension machine (SPT-53). Prototype wording until a trainer reviews it.
export const legExtension: ExercisePack = ExercisePackSchema.parse({
  id: 'leg-extension',
  name: 'Leg extension',
  spoken: ['leg extension', 'leg extensions', 'leg extension machine', 'quad extension'],
  machine: 'Leg extension machine',
  area: 'legs',
  targetRegions: ['quads'],
  how: {
    movement: 'Straighten your knees to lift the pad, hold for a moment, then lower it slowly.',
    position: [
      'Set the back pad so your knees line up with the machine pivot.',
      'Put the shin pad just above your ankles.',
      'Sit back and hold the side handles to keep your hips down.',
    ],
    mentalCue: 'Tighten the front of your thighs to straighten your legs.',
  },
  faults: [
    {
      id: 'kicking_the_weight',
      name: 'Kicking the weight up',
      feltRegions: ['lower_back', 'abs'],
      prior: 0.55,
      probe: 'Are you kicking the pad up fast and letting it drop?',
      fix: {
        focus: 'Lift for two counts, pause at the top, lower for three counts.',
        analogy: 'Like lifting a full glass, not flicking a ball.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'momentum_swing', pressureMovesTo: ['lower_back', 'abs'] },
    },
    {
      id: 'hips_lift_off_seat',
      name: 'Hips lift off the seat',
      feltRegions: ['abs', 'glutes'],
      prior: 0.45,
      probe: 'Does your bottom lift off the seat as you straighten your legs?',
      fix: {
        focus: 'Pull down on the handles and keep your bottom glued to the seat.',
        analogy: 'Like a seat belt holding you in the car.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'hips_lift_off', pressureMovesTo: ['abs'] },
    },
  ],
  movementSvg: 'leg_extension',
  loading: { unit: 'kg', stepKg: 5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Lever leg extension', url: 'https://exrx.net/WeightExercises/Quadriceps/LVLegExtension' }],
});
