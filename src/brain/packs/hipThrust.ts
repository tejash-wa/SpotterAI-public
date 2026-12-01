import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Glutes, barbell hip thrust (SPT-53). Prototype wording until a trainer reviews it.
export const hipThrust: ExercisePack = ExercisePackSchema.parse({
  id: 'hip-thrust',
  name: 'Hip thrust',
  spoken: ['hip thrust', 'hip thrusts', 'barbell hip thrust', 'hip thrust machine'],
  machine: 'Bench and barbell, or hip thrust machine',
  area: 'legs',
  targetRegions: ['glutes'],
  how: {
    movement: 'Drive your hips up until your body is flat from knees to shoulders, squeeze, then lower slowly.',
    position: [
      'Rest your upper back on the edge of a bench.',
      'Put the padded bar across your hips.',
      'Plant your feet so your shins are upright at the top.',
    ],
    mentalCue: 'Tuck your chin, keep your ribs down, and squeeze your bottom to lift.',
  },
  faults: [
    {
      id: 'arching_at_the_top',
      name: 'Lower back arches at the top',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'At the top, do your ribs flare up and your back arch?',
      fix: {
        focus: 'Keep your chin tucked and ribs down; stop when your body is flat.',
        analogy: 'Like a flat tabletop, not a bridge bending up.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'lower_back_arches', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'stopping_short',
      name: 'Hips stop short of the top',
      feltRegions: ['quads', 'hamstrings'],
      prior: 0.45,
      probe: 'Do your hips stop below a straight line at the top?',
      fix: {
        focus: 'Push until your hips line up with your knees, then squeeze for one count.',
        analogy: 'Like closing a drawer fully, not halfway.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'partial_range', pressureMovesTo: ['quads', 'hamstrings'] },
    },
  ],
  movementSvg: 'hip_thrust',
  loading: { unit: 'kg', stepKg: 5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Barbell hip thrust', url: 'https://exrx.net/WeightExercises/GluteusMaximus/BBHipThrust' }],
});
