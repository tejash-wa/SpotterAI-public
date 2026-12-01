import { lowerMovements } from './lower/index.ts';
import type { MovementRegistry } from './types.ts';
import { upperMovements } from './upper/index.ts';

/** Movement views by SVG id, other than the original pec fly view in MovementView.tsx. */
export const movementRegistry: MovementRegistry = { ...upperMovements, ...lowerMovements };
