import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Glutes, voice-only (SPT-53). Prototype wording until a trainer reviews it.
export const cableGluteKickback: ExercisePack = ExercisePackSchema.parse({
  id: 'cable-glute-kickback',
  name: 'Cable glute kickback',
  spoken: ['glute kickback', 'glute kickbacks', 'cable kickback', 'cable glute kickback', 'donkey kick'],
  machine: 'Cable machine with ankle strap',
  area: 'legs',
  targetRegions: ['glutes'],
  how: {
    movement: 'Push one leg straight back behind you, squeeze your bottom, then bring it forward slowly.',
    position: [
      'Strap the cable to one ankle at the lowest pulley.',
      'Hold the machine and lean forward a little with a flat back.',
      'Keep a small bend in your standing knee.',
    ],
    mentalCue: 'Push your heel back toward the wall behind you, using only your bottom.',
  },
  faults: [
    {
      id: 'arching_to_kick_higher',
      name: 'Arching the back to kick higher',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'Does your lower back bend as your leg goes up high?',
      fix: {
        focus: 'Stop when your leg is just behind you and keep your stomach tight.',
        analogy: 'Like kicking a door shut behind you, not kicking the ceiling.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'bending_the_knee',
      name: 'Curling the knee instead',
      feltRegions: ['hamstrings'],
      prior: 0.45,
      probe: 'Does your knee bend a lot as you kick back?',
      fix: {
        focus: 'Keep the working knee nearly straight and push through your heel.',
        analogy: 'Like pushing a box back with your heel.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable standing hip extension', url: 'https://exrx.net/WeightExercises/GluteusMaximus/CBStandingHipExtension' }],
});
