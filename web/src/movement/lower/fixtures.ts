import { ExercisePackSchema, type ExercisePack, type MovementControlId, type RegionId } from '../../../../src/brain/index.ts';
import type { LowerSvgId } from './rig.ts';

// Fixture packs for the lower-body movement views (SPT-52). The real packs are written in
// SPT-53; these stand in for tests and the harness so the views do not wait on them.
// Wording is placeholder coaching, not reviewed content.

interface FaultSeed { id: string; name: string; control: MovementControlId; to: RegionId[]; focus: string }

function fixture(id: string, name: string, svg: LowerSvgId, targetRegions: RegionId[], mentalCue: string, faults: FaultSeed[]): ExercisePack {
  return ExercisePackSchema.parse({
    id, name, spoken: [name.toLowerCase()], machine: name, area: 'legs', targetRegions,
    how: { movement: `${name}, slow and controlled.`, position: ['Set up so the joint lines up with the machine.'], mentalCue },
    faults: faults.map((fault) => ({
      id: fault.id, name: fault.name, feltRegions: fault.to, prior: 0.5,
      probe: `Does it feel like ${fault.name.toLowerCase()}?`,
      fix: { focus: fault.focus, analogy: 'Like moving through honey.' },
      loadAdjust: { kind: 'reduce_percent', percent: 10 },
      visual: { control: fault.control, pressureMovesTo: fault.to },
    })),
    movementSvg: svg,
    loading: { unit: 'kg', stepKg: 5, repRange: [8, 12], sets: 3 },
    status: 'prototype',
    sources: [{ title: 'Test fixture', url: 'https://example.com/fixture' }],
  });
}

export const lowerFixtures: Record<LowerSvgId, ExercisePack> = {
  leg_press: fixture('fixture-leg-press', 'Leg press', 'leg_press', ['quads', 'glutes'], 'Push the plate away through your whole foot.', [
    { id: 'knees_cave_in', name: 'Knees cave in', control: 'knees_cave', to: ['quads'], focus: 'Push your knees out so they track over your toes.' },
    { id: 'hips_curl_up', name: 'Hips curl off the seat', control: 'hips_lift_off', to: ['lower_back'], focus: 'Stop the sled before your hips leave the pad.' },
    { id: 'half_reps', name: 'Half reps', control: 'partial_range', to: ['quads'], focus: 'Bring your knees toward your chest every rep.' },
    { id: 'knees_snap_straight', name: 'Knees snap straight', control: 'lock_out_hard', to: ['calves'], focus: 'Stop just short of straight with a soft knee.' },
  ]),
  leg_extension: fixture('fixture-leg-extension', 'Leg extension', 'leg_extension', ['quads'], 'Lift with your thighs and squeeze at the top.', [
    { id: 'kicking_the_weight', name: 'Kicking the weight', control: 'momentum_swing', to: ['lower_back'], focus: 'Lift for two counts and lower for three.' },
    { id: 'hips_rise', name: 'Hips rise off the seat', control: 'hips_lift_off', to: ['hamstrings'], focus: 'Hold the handles and keep your seat down.' },
    { id: 'short_lift', name: 'Stopping short', control: 'partial_range', to: ['quads'], focus: 'Straighten your legs fully before you lower.' },
    { id: 'knees_slam', name: 'Knees slam straight', control: 'lock_out_hard', to: ['calves'], focus: 'Squeeze at the top without snapping your knees.' },
  ]),
  leg_curl: fixture('fixture-lying-leg-curl', 'Lying leg curl', 'leg_curl', ['hamstrings'], 'Pull your heels toward your seat.', [
    { id: 'hips_pop_up', name: 'Hips pop up', control: 'hips_lift_off', to: ['lower_back'], focus: 'Press your hips into the pad the whole rep.' },
    { id: 'jerking_up', name: 'Jerking the weight', control: 'momentum_swing', to: ['lower_back', 'upper_back'], focus: 'Keep your chest down and curl smoothly.' },
    { id: 'half_curl', name: 'Half curls', control: 'partial_range', to: ['calves'], focus: 'Bring your heels close to your seat.' },
  ]),
  squat: fixture('fixture-goblet-squat', 'Goblet squat', 'squat', ['quads', 'glutes'], 'Sit between your heels and stand up tall.', [
    { id: 'knees_cave_in', name: 'Knees cave in', control: 'knees_cave', to: ['quads'], focus: 'Spread the floor so your knees follow your toes.' },
    { id: 'heels_up', name: 'Heels lift', control: 'heels_lift', to: ['quads', 'calves'], focus: 'Keep your whole foot down and sit back a little.' },
    { id: 'back_rounds', name: 'Back rounds', control: 'back_rounds', to: ['lower_back'], focus: 'Hold the weight to your chest and keep your chest proud.' },
    { id: 'chest_drops', name: 'Chest drops forward', control: 'lean_forward', to: ['lower_back', 'hamstrings'], focus: 'Lead with your chest as you stand.' },
  ]),
  hip_thrust: fixture('fixture-hip-thrust', 'Hip thrust', 'hip_thrust', ['glutes'], 'Drive through your heels and squeeze your glutes at the top.', [
    { id: 'back_arches', name: 'Back arches at the top', control: 'lower_back_arches', to: ['lower_back'], focus: 'Tuck your chin and ribs, stop when your hips are level.' },
    { id: 'knees_cave_in', name: 'Knees cave in', control: 'knees_cave', to: ['quads'], focus: 'Push your knees out over your toes.' },
    { id: 'half_thrust', name: 'Hips stop low', control: 'partial_range', to: ['hamstrings'], focus: 'Finish with your hips level with your shoulders.' },
  ]),
};
