import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Back of shoulder, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const reversePecDeck: ExercisePack = ExercisePackSchema.parse({
  id: 'reverse-pec-deck',
  name: 'Reverse pec deck',
  spoken: ['reverse pec deck', 'reverse fly', 'reverse flies', 'rear delt fly', 'rear delt machine', 'reverse butterfly', 'reverse pec fly'],
  machine: 'Pec deck machine, facing the pad',
  area: 'shoulders',
  targetRegions: ['shoulders.rear'],
  how: {
    movement: 'Open your arms out wide and back in a big arc until they line up with your body, then bring them forward slowly.',
    position: [
      'Sit facing the pad, chest against it, handles at shoulder height.',
      'Hold the handles with a soft bend in your elbows.',
      'Keep your shoulders down, away from your ears.',
    ],
    mentalCue: 'Push your hands out to the side walls with the back of your shoulders.',
  },
  faults: [
    {
      id: 'blades_squeeze',
      name: 'Squeezing your shoulder blades',
      feltRegions: ['upper_back'],
      prior: 0.55,
      probe: 'Do you feel it mostly between your shoulder blades?',
      fix: {
        focus: 'Stop when your arms line up with your body; keep your shoulder blades wide.',
        analogy: 'Like opening a big curtain, not pinching a coin.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['upper_back'],
      prior: 0.45,
      probe: 'Do your shoulders rise toward your ears or neck as you open?',
      fix: {
        focus: 'Keep your shoulders low and your neck long the whole set.',
        analogy: 'Like your ears and shoulders are far apart friends.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'pulling_with_arms',
      name: 'Pulling with your arms',
      feltRegions: ['biceps', 'forearms', 'triceps'],
      prior: 0.4,
      probe: 'Are you bending your elbows and gripping hard to move the handles?',
      fix: {
        focus: 'Hold the handles loosely and keep the same soft elbow bend.',
        analogy: 'Like your arms are two oars; the shoulders row.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Lever seated reverse fly', url: 'https://exrx.net/WeightExercises/DeltoidPosterior/LVRearLateralRaise' }],
});
