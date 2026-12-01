import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Front of shoulder, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const frontRaise: ExercisePack = ExercisePackSchema.parse({
  id: 'front-raise',
  name: 'Dumbbell front raise',
  spoken: ['front raise', 'dumbbell front raise', 'front delt raise', 'plate raise'],
  machine: 'Dumbbells',
  area: 'shoulders',
  targetRegions: ['shoulders.front'],
  how: {
    movement: 'Lift the dumbbells straight in front of you up to shoulder height, then lower them slowly.',
    position: [
      'Stand tall with feet hip-width apart and knees soft.',
      'Hold the dumbbells in front of your thighs, palms facing your legs.',
      'Keep a small, fixed bend in your elbows.',
    ],
    mentalCue: 'Lift with the front of your shoulder; your arms are just long levers.',
  },
  faults: [
    {
      id: 'body_swings',
      name: 'Swinging the weight up',
      feltRegions: ['lower_back'],
      prior: 0.55,
      probe: 'Are you rocking your body back to get the weight up?',
      fix: {
        focus: 'Stand still, tighten your stomach and lift slower with lighter dumbbells.',
        analogy: 'Like standing steady in a moving metro without holding the bar.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.45,
      probe: 'Do your shoulders rise toward your ears as you lift?',
      fix: {
        focus: 'Keep your shoulders down and stop at shoulder height.',
        analogy: 'Like your arms lift while your shoulders stay asleep.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'elbows_bend',
      name: 'Curling the weight up',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.35,
      probe: 'Do your elbows bend more as the dumbbells rise?',
      fix: {
        focus: 'Keep the same small elbow bend from bottom to top.',
        analogy: 'Like holding out two long sticks in front of you.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 1, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ACE Exercise Library: Front raise', url: 'https://www.acefitness.org/resources/everyone/exercise-library/54/front-raise/' },
    { title: 'ExRx: Dumbbell front raise', url: 'https://exrx.net/WeightExercises/DeltoidAnterior/DBFrontRaise' },
  ],
});
