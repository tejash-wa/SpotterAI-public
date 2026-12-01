import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Calves, voice-only (SPT-53). Prototype wording until a trainer reviews it.
export const seatedCalfRaise: ExercisePack = ExercisePackSchema.parse({
  id: 'seated-calf-raise',
  name: 'Seated calf raise',
  spoken: ['seated calf raise', 'seated calf raises', 'seated calf', 'seated calf machine'],
  machine: 'Seated calf raise machine',
  area: 'legs',
  targetRegions: ['calves'],
  how: {
    movement: 'Lift your heels as high as you can to raise the pad, pause, then lower your heels slowly below the step.',
    position: [
      'Sit with the balls of your feet on the step.',
      'Set the pad snug on your lower thighs, just above the knees.',
      'Rest your hands lightly on the pad.',
    ],
    mentalCue: 'Push through your big toe and lift the pad with your heels.',
  },
  faults: [
    {
      id: 'pushing_with_hands',
      name: 'Lifting the pad with your hands',
      feltRegions: ['forearms', 'biceps'],
      prior: 0.55,
      probe: 'Are your hands pushing or pulling the pad up?',
      fix: {
        focus: 'Rest your hands on the pad and let only your heels lift it.',
        analogy: 'Like keeping your hands on a table while tapping your toes.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'leaning_back_to_lift',
      name: 'Leaning back to lift',
      feltRegions: ['quads', 'lower_back'],
      prior: 0.4,
      probe: 'Do you lean back or push with your thighs to move the pad?',
      fix: {
        focus: 'Sit tall and still; move only at the ankles with slow reps.',
        analogy: 'Like pressing a car pedal with just your foot.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Lever seated calf raise', url: 'https://exrx.net/WeightExercises/Soleus/LVSeatedCalfRaise' }],
});
