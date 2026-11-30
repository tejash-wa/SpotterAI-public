import { ExercisePackSchema, type ExercisePack } from './contract.ts';

// Test-only packs (SPT-43). SPT-44 owns the real packs in `packs/`; these stand in
// so the engine tests do not depend on that work landing first.

export const seatedRowFixture: ExercisePack = ExercisePackSchema.parse({
  id: 'seated-cable-row',
  name: 'Seated cable row',
  spoken: ['seated row', 'cable row', 'row'],
  machine: 'Seated cable row station',
  area: 'back',
  targetRegions: ['lats', 'upper_back'],
  how: {
    movement: 'Pull the handle to your stomach, then let your arms reach forward slowly.',
    position: ['Sit tall with a slight bend in your knees.'],
    mentalCue: 'Drive your elbows back past your ribs.',
  },
  faults: [
    {
      id: 'pulling_with_hands',
      name: 'Pulling with the hands',
      feltRegions: ['biceps', 'forearms'],
      prior: 0.7,
      probe: 'Do your hands start the pull before your elbows move?',
      fix: { focus: 'Lead with your elbows and let your hands just hold on.', analogy: 'Like elbowing a door shut behind you.' },
      loadAdjust: { kind: 'activation_set', reps: 3, percent: 50 },
    },
  ],
  movementSvg: null,
  loading: { unit: 'kg', stepKg: 5, repRange: [8, 12], sets: 3 },
  status: 'prototype',
  sources: [{ title: 'Test fixture', url: 'https://example.com/fixture' }],
});
