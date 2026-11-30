import { FormCoachRequestSchema, rowCoachingActionIds, type FormCoachRequest, type RowCoachingActionId } from './formCoachContract.ts';

// Layers 1 and 2 of a cue rarely change; the analogy (layer 3) is what evolves.
// An action that stayed off once may be tried again with a new analogy; after a
// second "still off" the action family is suppressed, however it is rephrased.
export const maximumStillOffPerAction = 2;

export function eligibleRowActions(input: FormCoachRequest): RowCoachingActionId[] {
  const request = FormCoachRequestSchema.parse(input);
  if (request.exerciseId !== 'seated-cable-row' || request.feltRegions.length !== 1 ||
      request.feltRegions[0]?.muscle !== 'lower_back') return [];
  const stillOff = new Map<RowCoachingActionId, number>();
  const count = (actionId: RowCoachingActionId) => stillOff.set(actionId, (stillOff.get(actionId) ?? 0) + 1);
  for (const outcome of request.priorOutcomes) {
    if (outcome.actionId && outcome.outcome === 'still_off') count(outcome.actionId);
  }
  if (request.feedback === 'still_off' && request.previousActionId) count(request.previousActionId);
  return rowCoachingActionIds.filter((actionId) => (stillOff.get(actionId) ?? 0) < maximumStillOffPerAction);
}
