import { ExercisePackSchema, type ExercisePack } from '../contract.ts';

// Side of shoulder, voice-only (SPT-50). Prototype wording until a trainer reviews it.
export const cableLateralRaise: ExercisePack = ExercisePackSchema.parse({
  id: 'cable-lateral-raise',
  name: 'Cable lateral raise',
  spoken: ['cable lateral raise', 'cable lateral', 'cable side raise', 'one arm cable raise', 'single arm cable lateral'],
  machine: 'Cable station with a low pulley and single handle',
  area: 'shoulders',
  targetRegions: ['shoulders.side'],
  how: {
    movement: 'Lift the handle out to your side up to shoulder height, then let it come back down slowly.',
    position: [
      'Set the pulley at the lowest point and stand side-on to the machine.',
      'Hold the handle in the hand farther from the machine, cable in front of your body.',
      'Hold the frame with your other hand and stand tall.',
    ],
    mentalCue: 'Reach your elbow out to the far wall.',
  },
  faults: [
    {
      id: 'shoulder_shrugs',
      name: 'Shoulder shrugs up',
      feltRegions: ['upper_back'],
      prior: 0.55,
      probe: 'Does your shoulder rise toward your ear as you lift?',
      fix: {
        focus: 'Keep your shoulder down and stop at shoulder height.',
        analogy: 'Like keeping your ear far away from your shoulder.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 15 },
    },
    {
      id: 'body_leans',
      name: 'Leaning away to pull',
      feltRegions: ['lower_back', 'abs'],
      prior: 0.45,
      probe: 'Are you leaning your body away from the machine to move the weight?',
      fix: {
        focus: 'Stand straight and let only your arm move.',
        analogy: 'Like a statue with one arm opening a gate.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 20 },
    },
    {
      id: 'pulling_with_hand',
      name: 'Pulling with the hand',
      feltRegions: ['shoulders.front', 'forearms'],
      prior: 0.35,
      probe: 'Are you gripping hard and bending your elbow to pull?',
      fix: {
        focus: 'Hold the handle loosely and lift with a long, soft arm.',
        analogy: 'Like your hand is just a hook; the shoulder does the work.',
      },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 2.5, repRange: [12, 15], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'ExRx: Cable one arm lateral raise', url: 'https://exrx.net/WeightExercises/DeltoidLateral/CBOneArmLateralRaise' }],
});
