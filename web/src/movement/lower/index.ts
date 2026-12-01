import type { MovementRegistry } from '../types.ts';
import { lowerMovementView } from './LowerMovement.tsx';

// Lower-body movement views (SPT-52): side views on one shared leg rig (rig.ts).
export const lowerMovements: MovementRegistry = {
  leg_press: lowerMovementView('leg_press'),
  leg_extension: lowerMovementView('leg_extension'),
  leg_curl: lowerMovementView('leg_curl'),
  squat: lowerMovementView('squat'),
  hip_thrust: lowerMovementView('hip_thrust'),
};
