import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Hamstrings and glutes, voice-only (SPT-53). Prototype wording until a trainer reviews it.
export const romanianDeadlift: ExercisePack = ExercisePackSchema.parse({
  id: 'romanian-deadlift',
  name: 'Romanian deadlift',
  spoken: ['romanian deadlift', 'romanian deadlifts', 'rdl', 'romanian', 'stiff leg deadlift'],
  machine: 'Barbell or two dumbbells',
  area: 'legs',
  targetRegions: ['hamstrings', 'glutes'],
  how: {
    movement: 'Push your hips back and slide the bar down your thighs until you feel a stretch, then push your hips forward to stand.',
    position: [
      'Stand with feet hip-width apart, holding the bar in front of your thighs.',
      'Keep a small bend in your knees that does not change.',
      'Keep your back flat and the bar close to your legs.',
    ],
    mentalCue: 'Shut a car door behind you with your bottom while your hands hold the bar.',
  },
  faults: [
    {
      id: 'bending_at_the_back',
      name: 'Bending at the back, not the hips',
      feltRegions: ['lower_back'],
      prior: 0.6,
      probe: 'Does your back round as the bar goes down?',
      fix: {
        focus: 'Push your hips back first and stop when your back starts to round.',
        analogy: 'Like bowing with a straight back, not bending to tie a shoe.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'squatting_it_down',
      name: 'Knees bend too much',
      feltRegions: ['quads'],
      prior: 0.45,
      probe: 'Do your knees bend more as the bar goes lower?',
      fix: {
        focus: 'Keep your shins still and move only your hips back.',
        analogy: 'Like a door hinge at your hips, not a folding chair.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'grip_gives_out',
      name: 'Grip gives out first',
      feltRegions: ['forearms'],
      prior: 0.35,
      probe: 'Does your grip get tired before your legs do?',
      fix: {
        focus: 'Use lifting straps so your hands just hold the bar.',
        analogy: 'Like hanging a bag on a hook instead of squeezing it.',
      },
      loadAdjust: { kind: 'none' },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [8, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Romanian deadlift', url: 'https://exrx.net/WeightExercises/OlympicLifts/RomanianDeadlift' }],
});
