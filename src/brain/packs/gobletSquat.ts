import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Quads and glutes, dumbbell goblet squat (SPT-53). Prototype wording until a trainer reviews it.
export const gobletSquat: ExercisePack = ExercisePackSchema.parse({
  id: 'goblet-squat',
  name: 'Goblet squat',
  spoken: ['goblet squat', 'goblet squats', 'dumbbell squat', 'squat', 'squats'],
  machine: 'One dumbbell',
  area: 'legs',
  targetRegions: ['quads', 'glutes'],
  how: {
    movement: 'Sit down between your heels until your thighs are about level with the floor, then stand back up.',
    position: [
      'Hold one dumbbell upright against your chest with both hands.',
      'Feet a little wider than your hips, toes turned out slightly.',
      'Keep your chest up and your whole foot flat on the floor.',
    ],
    mentalCue: 'Sit down into a low chair between your feet, then push the floor away.',
  },
  faults: [
    {
      id: 'chest_drops',
      name: 'Chest drops forward',
      feltRegions: ['lower_back'],
      prior: 0.55,
      probe: 'Does your chest tip toward the floor as you go down?',
      fix: {
        focus: 'Keep the dumbbell against your chest and your chest facing the wall ahead.',
        analogy: 'Like showing the logo on your T-shirt to someone in front.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'lean_forward', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'back_rounds_at_bottom',
      name: 'Back rounds at the bottom',
      feltRegions: ['lower_back'],
      prior: 0.4,
      probe: 'At the bottom, does your lower back round and tuck under?',
      fix: {
        focus: 'Go down only as far as your back stays flat.',
        analogy: 'Like keeping a book balanced flat on your back.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'back_rounds', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'heels_lift',
      name: 'Heels lift off the floor',
      feltRegions: ['calves'],
      prior: 0.4,
      probe: 'Do your heels come up as you squat down?',
      fix: {
        focus: 'Keep your weight in the middle of your foot and heels down.',
        analogy: 'Like your feet are stuck in wet cement.',
      },
      loadAdjust: { kind: 'none' },
      visual: { control: 'heels_lift', pressureMovesTo: ['calves'] },
    },
  ],
  movementSvg: 'squat',
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Dumbbell front squat', url: 'https://exrx.net/WeightExercises/Quadriceps/DBFrontSquat' }],
});
