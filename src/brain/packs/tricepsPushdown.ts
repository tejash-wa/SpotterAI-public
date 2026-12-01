import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Triceps, with the triceps_pushdown movement SVG (SPT-50). Prototype wording until a
// trainer reviews it.
export const tricepsPushdown: ExercisePack = ExercisePackSchema.parse({
  id: 'triceps-pushdown',
  name: 'Cable triceps pushdown',
  spoken: ['triceps pushdown', 'tricep pushdown', 'pushdown', 'push down', 'rope pushdown', 'cable pushdown', 'tricep pressdown'],
  machine: 'Cable station with a bar or rope, pulley set high',
  area: 'arms',
  targetRegions: ['triceps'],
  how: {
    movement: 'Push the bar down until your arms are straight, then let it rise slowly until your forearms are just above parallel.',
    position: [
      'Stand close to the machine with feet hip-width apart and a small lean forward.',
      'Hold the bar or rope at chest height.',
      'Tuck your elbows in at your sides and keep them there.',
    ],
    mentalCue: 'Only your forearms move, like the hands of a clock.',
  },
  faults: [
    {
      id: 'elbows_drift_forward',
      name: 'Elbows drift forward',
      feltRegions: ['shoulders.front', 'lats'],
      prior: 0.55,
      probe: 'Do your elbows swing forward as the bar comes up?',
      fix: {
        focus: 'Pin your elbows to your sides and stop the bar at chest height.',
        analogy: 'Like your elbows are nailed to your ribs.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'elbows_forward', pressureMovesTo: ['shoulders.front', 'lats'] },
    },
    {
      id: 'elbows_flare',
      name: 'Elbows flare out',
      feltRegions: ['shoulders.front', 'chest.lower'],
      prior: 0.45,
      probe: 'Do your elbows point out to the sides as you push down?',
      fix: {
        focus: 'Keep your elbows tucked close to your body all the way down.',
        analogy: 'Like walking through a narrow door with your arms in.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'elbows_flare', pressureMovesTo: ['shoulders.front', 'chest.lower'] },
    },
    {
      id: 'leaning_over',
      name: 'Leaning over the bar',
      feltRegions: ['chest.lower', 'abs'],
      prior: 0.4,
      probe: 'Are you leaning your body over the bar to push it down?',
      fix: {
        focus: 'Stand taller, go lighter and let only your arms push.',
        analogy: 'Like pressing a doorbell, not leaning on the door.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'lean_forward', pressureMovesTo: ['chest.lower', 'abs'] },
    },
  ],
  movementSvg: 'triceps_pushdown',
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable pushdown', url: 'https://exrx.net/WeightExercises/Triceps/CBPushdown' }],
});
