import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Back of shoulder and upper back, voice-only (SPT-50). Prototype wording until a
// trainer reviews it.
export const facePull: ExercisePack = ExercisePackSchema.parse({
  id: 'face-pull',
  name: 'Face pull',
  spoken: ['face pull', 'face pulls', 'rope face pull', 'cable face pull', 'rope pull'],
  machine: 'Cable station with a rope, pulley at face height',
  area: 'shoulders',
  targetRegions: ['shoulders.rear', 'upper_back'],
  how: {
    movement: 'Pull the rope toward your face, splitting the ends apart beside your ears, then let your arms go long slowly.',
    position: [
      'Set the pulley at face height and hold the rope with thumbs pointing back.',
      'Step back so the weight lifts off the stack, feet hip-width apart.',
      'Stand tall with your stomach tight and chest up.',
    ],
    mentalCue: 'Pull your elbows high and wide, like showing your biceps behind your ears.',
  },
  faults: [
    {
      id: 'pulling_with_arms',
      name: 'Pulling with your arms',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.55,
      probe: 'Do you feel it mostly in the front of your arms?',
      fix: {
        focus: 'Lead with your elbows high and wide; your hands just hold the rope.',
        analogy: 'Like your hands are hooks and your elbows are the engine.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'leaning_back',
      name: 'Leaning back to pull',
      feltRegions: ['lower_back'],
      prior: 0.45,
      probe: 'Are you leaning back to get the rope to your face?',
      fix: {
        focus: 'Stand tall and still; only your arms and shoulders move.',
        analogy: 'Like standing against a wall while you pull.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'elbows_drop',
      name: 'Elbows drop into a row',
      feltRegions: ['lats'],
      prior: 0.4,
      probe: 'Do your elbows drop down to your ribs as you pull?',
      fix: {
        focus: 'Keep your elbows at shoulder height and pull the rope to your nose.',
        analogy: 'Like pulling open two curtains at eye level.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable standing rear delt row (with rope)', url: 'https://exrx.net/WeightExercises/DeltoidPosterior/CBStandingRearDeltRowRope' }],
});
