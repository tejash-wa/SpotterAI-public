import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lower back, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const backExtension: ExercisePack = ExercisePackSchema.parse({
  id: 'back-extension',
  name: 'Back extension',
  spoken: ['back extension', 'back extensions', 'hyperextension', 'hyper extension', 'roman chair', 'lower back machine'],
  machine: 'Angled back extension bench (Roman chair)',
  area: 'back',
  targetRegions: ['lower_back'],
  how: {
    movement: 'Bend forward slowly at the hips, then lift your body back up until it makes a straight line with your legs.',
    position: [
      'Set the pad so its top edge sits just below your hip bones.',
      'Hook your heels under the foot pads and cross your arms on your chest.',
      'Keep your neck in line with your back, eyes on the floor.',
    ],
    mentalCue: 'Lift your chest up like a plank rising, and stop at a straight line.',
  },
  faults: [
    {
      id: 'pad_too_high',
      name: 'Pad set too high',
      feltRegions: ['abs', 'hamstrings'],
      prior: 0.5,
      probe: 'Is the pad pressing into your stomach instead of your hips?',
      fix: {
        focus: 'Lower the pad so its top edge sits just below your hip bones.',
        analogy: 'Like folding over a table edge at your hips.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'legs_do_the_work',
      name: 'Legs doing the work',
      feltRegions: ['hamstrings', 'glutes'],
      prior: 0.45,
      probe: 'Do you feel it mostly in the back of your thighs or your butt?',
      fix: {
        focus: 'Go slower, round down a little, then lift by straightening your back first.',
        analogy: 'Like slowly stacking coins, one on top of the other.',
      },
      loadAdjust: { kind: 'activation_set', reps: 8, percent: 30 },
    },
    {
      id: 'neck_cranks',
      name: 'Looking up',
      feltRegions: ['upper_back'],
      prior: 0.35,
      probe: 'Are you lifting your head to look forward at the top?',
      fix: {
        focus: 'Keep your eyes on the floor and your neck in line with your back.',
        analogy: 'Like holding a small ball under your chin.',
      },
      loadAdjust: { kind: 'none' },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: 45 degree hyperextension (hands behind hips)', url: 'https://exrx.net/WeightExercises/ErectorSpinae/BW45HyperextensionHips' }],
});
