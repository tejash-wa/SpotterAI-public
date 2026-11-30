import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lats, voice-only. Prototype wording until a trainer reviews it.
export const latPulldown: ExercisePack = ExercisePackSchema.parse({
  id: 'lat-pulldown',
  name: 'Lat pulldown',
  spoken: ['lat pulldown', 'pulldown', 'pull down', 'lat pull down', 'lat machine', 'lats pulldown'],
  machine: 'Lat pulldown machine',
  area: 'back',
  targetRegions: ['lats'],
  how: {
    movement: 'Pull the bar down to your upper chest by bringing your elbows down to your sides, then let it rise slowly.',
    position: [
      'Set the thigh pad so your legs are locked in snugly.',
      'Hold the bar a little wider than your shoulders.',
      'Sit tall with a small lean back and chest up.',
    ],
    mentalCue: 'Pull your elbows down into your back pockets.',
  },
  faults: [
    {
      id: 'grip_gives_out',
      name: 'Grip gives out first',
      feltRegions: ['forearms'],
      prior: 0.5,
      probe: 'Does your grip get tired before your back does?',
      fix: {
        focus: 'Use lifting straps so your hands just hold and your back does the pulling.',
        analogy: 'Like hanging a bag on a hook instead of squeezing it.',
      },
      loadAdjust: { kind: 'none' },
    },
    {
      id: 'lats_not_switching_on',
      name: 'Lats not switching on',
      feltRegions: ['biceps', 'shoulders.rear'],
      prior: 0.55,
      probe: 'Do you feel nothing at the sides of your back?',
      fix: {
        focus: 'Go lighter, do three easy reps feeling your lats, then your working set.',
        analogy: 'Like waking a sleepy friend before asking for help.',
      },
      loadAdjust: { kind: 'activation_set', reps: 3, percent: 40 },
    },
    {
      id: 'leaning_back_too_far',
      name: 'Leaning back too far',
      feltRegions: ['lower_back', 'biceps'],
      prior: 0.45,
      probe: 'Are you leaning far back to get the bar down?',
      fix: {
        focus: 'Lean back only a little and pull the bar to your upper chest.',
        analogy: 'Like sitting back in a chair, not lying down in it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ACE Exercise Library: Seated lat pulldown', url: 'https://www.acefitness.org/resources/everyone/exercise-library/158/seated-lat-pulldown/' }],
});
