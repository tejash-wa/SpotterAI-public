import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Calves, voice-only (SPT-53). Prototype wording until a trainer reviews it.
export const standingCalfRaise: ExercisePack = ExercisePackSchema.parse({
  id: 'standing-calf-raise',
  name: 'Standing calf raise',
  spoken: ['standing calf raise', 'standing calf raises', 'calf raise', 'calf raises', 'calf machine'],
  machine: 'Standing calf raise machine or Smith machine',
  area: 'legs',
  targetRegions: ['calves'],
  how: {
    movement: 'Rise up onto your toes as high as you can, pause, then lower your heels slowly below the step.',
    position: [
      'Stand with the balls of your feet on the edge of the step.',
      'Shoulders under the pads, body tall.',
      'Keep your knees straight but not locked.',
    ],
    mentalCue: 'Push the step down with your big toe and stand tall on tiptoe.',
  },
  faults: [
    {
      id: 'bouncing_with_knees',
      name: 'Bouncing with your knees',
      feltRegions: ['quads'],
      prior: 0.55,
      probe: 'Are your knees bending to bounce the weight up?',
      fix: {
        focus: 'Keep your knees still; pause one second at the top and bottom.',
        analogy: 'Like rising on tiptoe to reach a high shelf, slowly.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'shoulders_carry_load',
      name: 'Shoulders carry the load',
      feltRegions: ['upper_back', 'shoulders.front'],
      prior: 0.35,
      probe: 'Do your shoulders or neck tire before your calves?',
      fix: {
        focus: 'Go lighter and stand tall so the pads sit on your shoulders, not your neck.',
        analogy: 'Like carrying a backpack with straight posture.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Lever standing calf raise', url: 'https://exrx.net/WeightExercises/Gastrocnemius/LVStandingCalfRaise' }],
});
