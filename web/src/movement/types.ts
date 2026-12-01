import type { ComponentType } from 'react';

import type { ExercisePack, MovementSvgId } from '../../../src/brain/index.ts';

/**
 * A complete interactive movement view for one SVG id: the animated figure, the pressure
 * glow on the pack's target regions, one control per fault `visual.control` (from
 * `movementSvgControls[id]`) that bends the pose and moves the glow to `pressureMovesTo`,
 * and a caption with the fault name and fix focus. `highlightFaultId` pre-activates a fault.
 */
export interface FigureMovementProps {
  readonly pack: ExercisePack;
  readonly highlightFaultId: string | undefined;
}

export type MovementRegistry = Partial<Record<MovementSvgId, ComponentType<FigureMovementProps>>>;
