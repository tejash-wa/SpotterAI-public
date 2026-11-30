import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Seed pack (SPT-42 step 0). The knowledge-author agent (SPT-44) extends faults and
// wording; keep ids stable because memory and the movement SVG refer to them.
export const seatedPecFly: ExercisePack = ExercisePackSchema.parse({
  id: 'seated-pec-fly',
  name: 'Seated pec fly',
  spoken: ['pec fly', 'pec deck', 'chest fly', 'fly machine', 'butterfly', 'flies', 'fly'],
  machine: 'Pec deck machine',
  area: 'chest',
  targetRegions: ['chest.middle'],
  how: {
    movement: 'Bring the handles together in a wide hugging arc in front of your chest, then open slowly until you feel a light stretch.',
    position: [
      'Set the seat so the handles line up with the middle of your chest.',
      'Sit tall with your back and shoulder blades pressed into the pad.',
      'Keep a soft, fixed bend in your elbows the whole time.',
    ],
    mentalCue: 'Squeeze your biceps toward each other; your hands just come along.',
  },
  faults: [
    {
      id: 'shoulders_roll_forward',
      name: 'Shoulders roll forward',
      feltRegions: ['shoulders.front', 'shoulders.rear'],
      prior: 0.55,
      probe: 'Do your shoulders lift off the pad when the handles meet?',
      fix: {
        focus: 'Keep your shoulder blades pinned to the pad and stop when your hands meet.',
        analogy: 'Like closing two big doors without leaning in.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
      visual: { control: 'shoulders_roll_forward', pressureMovesTo: ['shoulders.front'] },
    },
    {
      id: 'elbows_behind_body',
      name: 'Opening too far back',
      feltRegions: ['shoulders.front', 'shoulders.rear'],
      prior: 0.45,
      probe: 'On the way back, do your elbows go behind your body?',
      fix: {
        focus: 'Open only until your elbows line up with your shoulders.',
        analogy: 'Like opening your arms for a hug, not for a stretch.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'elbows_behind_body', pressureMovesTo: ['shoulders.front', 'shoulders.rear'] },
    },
    {
      id: 'elbows_drop',
      name: 'Elbows drop below the handles',
      feltRegions: ['shoulders.front', 'biceps'],
      prior: 0.35,
      probe: 'Do your elbows sink lower than your hands as you squeeze?',
      fix: {
        focus: 'Keep your elbows up at the same height as your hands.',
        analogy: 'Like carrying a big tray on your forearms.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'elbows_drop', pressureMovesTo: ['shoulders.front', 'biceps'] },
    },
    {
      id: 'pushing_with_hands',
      name: 'Pushing with your hands',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.6,
      probe: 'Are you gripping hard or bending your elbows to push the handles?',
      fix: {
        focus: 'Hold the handles loosely and squeeze with the inside of your upper arms.',
        analogy: 'Like closing a door with your forearm, not your fingers.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: 'pull_with_hands', pressureMovesTo: ['biceps', 'forearms'] },
    },
    {
      id: 'seat_height_off',
      name: 'Seat at the wrong height',
      feltRegions: ['shoulders.front', 'upper_back'],
      prior: 0.3,
      probe: 'Are the handles higher than the middle of your chest?',
      fix: {
        focus: 'Move the seat so the handles meet in line with your mid-chest.',
        analogy: 'Like fixing a chair so the table is at the right height.',
      },
      loadAdjust: { kind: 'none' },
      visual: { control: 'shoulder_blades_lift', pressureMovesTo: ['shoulders.front', 'upper_back'] },
    },
  ],
  movementSvg: 'pec_fly',
  loading: { unit: 'kg', stepKg: 2.5, repRange: [10, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ACE Exercise Library: Lying chest fly', url: 'https://www.acefitness.org/resources/everyone/exercise-library/21/lying-chest-fly/' }],
});
