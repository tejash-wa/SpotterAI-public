import { ExercisePackSchema, type AreaId, type ExercisePack, type MovementControlId, type RegionId } from '../../../../src/brain/index.ts';
import type { UpperSvgId } from './exercises.ts';

// Fixture packs for the upper-body views (SPT-51). The real packs are written in SPT-50;
// these stand in so the views, tests and harness do not wait on that work. Each fixture
// gives one fault per control the contract allows for its SVG.

interface FaultSeed { readonly id: string; readonly name: string; readonly control: MovementControlId; readonly to: readonly RegionId[]; readonly focus: string }

function fixture(svg: UpperSvgId, name: string, area: AreaId, targetRegions: readonly RegionId[], mentalCue: string, faults: readonly FaultSeed[]): ExercisePack {
  return ExercisePackSchema.parse({
    id: `fixture-${svg.replace(/_/g, '-')}`,
    name,
    spoken: [name.toLowerCase()],
    machine: 'Fixture machine',
    area,
    targetRegions,
    how: { movement: 'Fixture movement line.', position: ['Fixture position line.'], mentalCue },
    faults: faults.map((fault, index) => ({
      id: fault.id,
      name: fault.name,
      feltRegions: fault.to,
      prior: 0.5 - index * 0.1,
      probe: `Does it feel like ${fault.name.toLowerCase()}?`,
      fix: { focus: fault.focus, analogy: 'Fixture analogy line.' },
      loadAdjust: { kind: 'none' },
      visual: { control: fault.control, pressureMovesTo: fault.to },
    })),
    movementSvg: svg,
    loading: { unit: 'kg', stepKg: 2.5, repRange: [8, 12], sets: 3 },
    status: 'prototype',
    sources: [{ title: 'Test fixture', url: 'https://example.com/fixture' }],
  });
}

export const upperFixtures: Readonly<Record<UpperSvgId, ExercisePack>> = {
  lat_pulldown: fixture('lat_pulldown', 'Lat pulldown', 'back', ['lats'], 'Pull your elbows down into your back pockets.', [
    { id: 'leaning_back_too_far', name: 'Leaning back too far', control: 'torso_lean_back', to: ['lower_back', 'upper_back'], focus: 'Lean back only slightly and keep your chest tall.' },
    { id: 'pulling_with_hands', name: 'Pulling with the hands', control: 'pull_with_hands', to: ['biceps', 'forearms'], focus: 'Hold the bar loosely and drive your elbows down.' },
    { id: 'shoulders_shrug', name: 'Shoulders shrug up', control: 'shrug_shoulders', to: ['upper_back'], focus: 'Pull your shoulders down before you pull the bar.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['biceps'], focus: 'Bring the bar to your upper chest every rep.' },
  ]),
  seated_row: fixture('seated_row', 'Seated cable row', 'back', ['lats', 'upper_back'], 'Drive your elbows back past your ribs.', [
    { id: 'torso_swings', name: 'Torso swings back', control: 'torso_lean_back', to: ['lower_back'], focus: 'Keep your chest still and move only your arms.' },
    { id: 'pulling_with_hands', name: 'Pulling with the hands', control: 'pull_with_hands', to: ['biceps', 'forearms'], focus: 'Lead with your elbows; hands just hold on.' },
    { id: 'shoulders_shrug', name: 'Shoulders shrug up', control: 'shrug_shoulders', to: ['upper_back'], focus: 'Keep your shoulders low and away from your ears.' },
    { id: 'back_rounds', name: 'Back rounds at the reach', control: 'back_rounds', to: ['lower_back'], focus: 'Reach with your arms, not by curling your back.' },
  ]),
  bench_press: fixture('bench_press', 'Bench press', 'chest', ['chest.middle'], 'Push yourself away from the bar.', [
    { id: 'elbows_flare', name: 'Elbows flare out', control: 'elbows_flare', to: ['shoulders.front'], focus: 'Tuck your elbows to about 45 degrees.' },
    { id: 'shoulders_lift_off_bench', name: 'Shoulders lift off the bench', control: 'shoulder_blades_lift', to: ['shoulders.front'], focus: 'Pin your shoulder blades back and down.' },
    { id: 'back_arches_high', name: 'Lower back arches high', control: 'lower_back_arches', to: ['lower_back'], focus: 'Keep a small arch and your hips on the bench.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['triceps'], focus: 'Lower the bar until it lightly touches your chest.' },
  ]),
  shoulder_press: fixture('shoulder_press', 'Shoulder press', 'shoulders', ['shoulders.front', 'shoulders.side'], 'Press up and slightly back over your head.', [
    { id: 'back_arches', name: 'Lower back arches', control: 'lower_back_arches', to: ['lower_back', 'chest.upper'], focus: 'Brace your stomach and keep your back on the pad.' },
    { id: 'elbows_flare', name: 'Elbows flare back', control: 'elbows_flare', to: ['shoulders.front'], focus: 'Keep your elbows slightly in front of your body.' },
    { id: 'shoulders_shrug', name: 'Shoulders shrug up', control: 'shrug_shoulders', to: ['upper_back'], focus: 'Keep space between your shoulders and ears.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['triceps'], focus: 'Press all the way up until your arms are straight.' },
  ]),
  lateral_raise: fixture('lateral_raise', 'Lateral raise', 'shoulders', ['shoulders.side'], 'Push the weights out to the walls.', [
    { id: 'swinging', name: 'Swinging the weights', control: 'momentum_swing', to: ['lower_back'], focus: 'Stand still and raise slowly.' },
    { id: 'shoulders_shrug', name: 'Shoulders shrug up', control: 'shrug_shoulders', to: ['upper_back'], focus: 'Keep your shoulders down as your arms rise.' },
    { id: 'wrists_lead', name: 'Wrists lead the lift', control: 'wrists_bend', to: ['forearms'], focus: 'Lead with your elbows; hands stay level.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['shoulders.front'], focus: 'Raise until your arms are level with your shoulders.' },
  ]),
  biceps_curl: fixture('biceps_curl', 'Biceps curl', 'arms', ['biceps'], 'Keep your elbows pinned to your sides.', [
    { id: 'swinging', name: 'Swinging the weights', control: 'momentum_swing', to: ['lower_back'], focus: 'Stand still; only your forearms move.' },
    { id: 'elbows_drift_forward', name: 'Elbows drift forward', control: 'elbows_forward', to: ['shoulders.front'], focus: 'Keep your elbows by your ribs the whole rep.' },
    { id: 'wrists_curl', name: 'Wrists curl in', control: 'wrists_bend', to: ['forearms'], focus: 'Keep your wrists straight and strong.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['forearms'], focus: 'Curl all the way up, then lower all the way down.' },
  ]),
  triceps_pushdown: fixture('triceps_pushdown', 'Triceps pushdown', 'arms', ['triceps'], 'Push the bar down until your arms are straight.', [
    { id: 'elbows_flare', name: 'Elbows flare out', control: 'elbows_flare', to: ['shoulders.front'], focus: 'Keep your elbows tucked against your sides.' },
    { id: 'elbows_drift_forward', name: 'Elbows drift forward', control: 'elbows_forward', to: ['shoulders.front', 'lats'], focus: 'Pin your elbows; only your forearms move.' },
    { id: 'leaning_over', name: 'Leaning over the bar', control: 'lean_forward', to: ['chest.lower', 'shoulders.front'], focus: 'Stand tall with a slight lean only.' },
    { id: 'half_reps', name: 'Stopping halfway', control: 'partial_range', to: ['forearms'], focus: 'Straighten your arms fully at the bottom.' },
  ]),
};
