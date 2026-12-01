import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Quads, 45° leg press (SPT-53). Prototype wording until a trainer reviews it.
export const legPress: ExercisePack = ExercisePackSchema.parse({
  id: 'leg-press',
  name: 'Leg press',
  spoken: ['leg press', 'leg presses', 'leg press machine', '45 degree leg press', 'sled press'],
  machine: '45° leg press machine',
  area: 'legs',
  targetRegions: ['quads'],
  how: {
    movement: 'Lower the platform by bending your knees toward your chest, then press it back up without locking your knees.',
    position: [
      'Sit with your back and hips flat against the pad.',
      'Feet shoulder-width apart in the middle of the platform.',
      'Hold the side handles lightly and keep your knees in line with your toes.',
    ],
    mentalCue: 'Push the platform away through your whole foot, like standing up from a deep chair.',
  },
  faults: [
    {
      id: 'hips_curl_off_seat',
      name: 'Hips curl off the seat',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'At the bottom, does your tailbone lift off the seat?',
      fix: {
        focus: 'Lower only as far as your hips stay flat on the seat.',
        analogy: 'Like sitting deep in a chair without sliding off it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'hips_lift_off', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'feet_too_high',
      name: 'Feet too high on the platform',
      feltRegions: ['glutes', 'hamstrings'],
      prior: 0.45,
      probe: 'Are your feet near the top edge of the platform?',
      fix: {
        focus: 'Move your feet to the middle so your knees bend more.',
        analogy: 'Like climbing a steep stair, not a small step.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'partial_range', pressureMovesTo: ['glutes', 'hamstrings'] },
    },
  ],
  movementSvg: 'leg_press',
  loading: { unit: 'kg', stepKg: 10, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Sled 45° leg press', url: 'https://exrx.net/WeightExercises/Quadriceps/SL45LegPress' }],
});
