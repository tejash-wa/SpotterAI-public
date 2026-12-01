import type { MovementRegistry } from '../types.ts';
import { upperSvgIds } from './exercises.ts';
import { upperMovementFor } from './UpperMovement.tsx';

// SPT-51: upper-body movement views (lat_pulldown, seated_row, bench_press, shoulder_press,
// lateral_raise, biceps_curl, triceps_pushdown), all drawn by the shared rig in rig.ts.
export const upperMovements: MovementRegistry = Object.fromEntries(upperSvgIds.map((id) => [id, upperMovementFor(id)]));
