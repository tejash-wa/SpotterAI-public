import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lower chest, voice-only. Prototype wording until a trainer reviews it.
export const declinePress: ExercisePack = ExercisePackSchema.parse({
  id: 'decline-press',
  name: 'Decline press',
  spoken: ['decline press', 'decline bench', 'decline bench press', 'decline cable press', 'decline'],
  machine: 'Decline bench or cable station',
  area: 'chest',
  targetRegions: ['chest.lower'],
  how: {
    movement: 'Press the weight down and forward toward your lower chest line, then let it come back slowly.',
    position: [
      'Hook your legs under the pads, or sit tall with the cables set high behind you.',
      'Keep your shoulder blades back and down, chest proud.',
      'Hold the handles or bar a little wider than your shoulders.',
    ],
    mentalCue: 'Push toward your belly button, like you are pressing the weight downhill.',
  },
  faults: [
    {
      id: 'shoulders_roll_forward',
      name: 'Shoulders roll forward',
      feltRegions: ['shoulders.front'],
      prior: 0.55,
      probe: 'At the end of the push, do your shoulders round forward?',
      fix: {
        focus: 'Keep your chest proud and stop when your arms are straight.',
        analogy: 'Like pushing a heavy cart without hunching over it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
    {
      id: 'pressing_with_arms',
      name: 'Pushing with only the arms',
      feltRegions: ['triceps'],
      prior: 0.45,
      probe: 'Is the back of your arm tiring before your chest?',
      fix: {
        focus: 'Slow down and squeeze your lower chest to move the weight.',
        analogy: 'Like pressing a big sponge flat with your whole chest.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ACE Exercise Library: Seated decline cable press', url: 'https://www.acefitness.org/resources/everyone/exercise-library/166/seated-decline-cable-press/' }],
});
