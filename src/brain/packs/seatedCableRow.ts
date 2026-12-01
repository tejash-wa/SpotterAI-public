import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Lats and upper back, with the seated_row movement SVG (SPT-50). Prototype wording until a trainer reviews it.
export const seatedCableRow: ExercisePack = ExercisePackSchema.parse({
  id: 'seated-cable-row',
  name: 'Seated cable row',
  spoken: ['seated row', 'cable row', 'seated cable row', 'row', 'rowing', 'low row'],
  machine: 'Seated cable row station',
  area: 'back',
  targetRegions: ['lats', 'upper_back'],
  how: {
    movement: 'Pull the handle to your stomach by driving your elbows back, then let your arms go long slowly.',
    position: [
      'Sit tall with feet on the plates and knees slightly bent.',
      'Keep your chest up and your back straight, not rounded.',
      'Start each rep by pulling your shoulders back, then bend the elbows.',
    ],
    mentalCue: 'Your hands are just hooks; your elbows do the pulling.',
  },
  faults: [
    {
      id: 'pulling_with_hands',
      name: 'Pulling with your arms',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.6,
      probe: 'Do you feel it mostly in the front of your arms?',
      fix: {
        focus: 'Lead with your elbows and drive them back past your ribs.',
        analogy: 'Like elbowing someone standing behind you; hands are just hooks.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'pull_with_hands', pressureMovesTo: ['biceps', 'forearms'] },
    },
    {
      id: 'torso_swings',
      name: 'Rocking your body',
      feltRegions: ['lower_back'],
      prior: 0.5,
      probe: 'Are you rocking back and forth to move the weight?',
      fix: {
        focus: 'Keep your body still and tall; only the arms and shoulder blades move.',
        analogy: 'Like rowing a boat while sitting on a stool.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'torso_lean_back', pressureMovesTo: ['lower_back'] },
    },
    {
      id: 'shoulders_shrug',
      name: 'Shoulders shrug up',
      feltRegions: ['shoulders.front', 'shoulders.rear'],
      prior: 0.4,
      probe: 'Do your shoulders rise toward your ears as you pull?',
      fix: {
        focus: 'Keep your shoulders down and back as you pull.',
        analogy: 'Like putting your shoulder blades into your back pockets.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'shrug_shoulders', pressureMovesTo: ['shoulders.front', 'shoulders.rear'] },
    },
    {
      id: 'back_rounds',
      name: 'Back rounds forward',
      feltRegions: ['lower_back'],
      prior: 0.35,
      probe: 'When your arms go long, does your back round forward?',
      fix: {
        focus: 'Keep your chest up and stop the stretch before your back rounds.',
        analogy: 'Like sitting tall at a desk, not slumping over it.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'back_rounds', pressureMovesTo: ['lower_back'] },
    },
  ],
  movementSvg: 'seated_row',
  loading: { unit: 'kg', stepKg: 5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [
    { title: 'ACE Exercise Library: Seated row (selectorized machine)', url: 'https://www.acefitness.org/resources/everyone/exercise-library/168/seated-row/' },
    { title: 'ACE Exercise Library: Seated row (cables)', url: 'https://www.acefitness.org/resources/everyone/exercise-library/48/seated-row/' },
  ],
});
