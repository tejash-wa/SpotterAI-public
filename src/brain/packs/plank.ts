import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Abs, voice-only (SPT-53). Prototype wording until a trainer reviews it.
// The contract has no timed holds yet, so repRange holds seconds; see docs/OPEN_PROBLEMS.md.
export const plank: ExercisePack = ExercisePackSchema.parse({
  id: 'plank',
  name: 'Plank',
  spoken: ['plank', 'planks', 'front plank', 'forearm plank'],
  machine: 'Floor mat',
  area: 'core',
  targetRegions: ['abs'],
  how: {
    movement: 'Hold your body in one straight line from head to heels, breathing steadily.',
    position: [
      'Forearms on the mat with elbows under your shoulders.',
      'Legs straight, up on your toes.',
      'Squeeze your bottom and pull your belly button in.',
    ],
    mentalCue: 'Be a stiff wooden plank, not a hammock.',
  },
  faults: [
    {
      id: 'hips_sag',
      name: 'Hips sag down',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'Are your hips dropping lower than your shoulders?',
      fix: {
        focus: 'Squeeze your bottom and tuck your hips under a little.',
        analogy: 'Like a bridge that must not dip in the middle.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'hips_too_high',
      name: 'Hips pushed up high',
      feltRegions: ['shoulders.front'],
      prior: 0.4,
      probe: 'Are your hips higher than your shoulders, like a tent?',
      fix: {
        focus: 'Lower your hips until your body is one straight line.',
        analogy: 'Like a tabletop, not a tent.',
      },
      loadAdjust: { kind: 'none' },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [20, 40], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Front plank', url: 'https://exrx.net/WeightExercises/RectusAbdominis/BWFrontPlank' }],
});
