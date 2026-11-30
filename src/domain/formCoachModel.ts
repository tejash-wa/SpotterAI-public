import { FormCoachRequestSchema, FormCoachResponseSchema, type FormCoachRequest, type FormCoachResponse, type RowCoachingActionId } from './formCoachContract.ts';
import { eligibleRowActions } from './rowCoachPolicy.ts';
import {
  composeSpokenCue, cueChainContentVersion, cueChainContext, CueChainModelOutputSchema,
  analogyMemory, maximumSpokenWords, seatedRowCueLayers, splitSpokenCue, spokenWordCount, validateAnalogy,
} from './coachCueChain.ts';

// Paraphrased movement facts from ACE's seated-row exercise reference. These are
// grounding for an experimental response, not a claim of individual diagnosis.
export const seatedRowReference = {
  sourceId: 'ace-seated-row-draft-v1' as const,
  sourceUrl: 'https://www.acefitness.org/resources/everyone/exercise-library/48/seated-row/',
  actions: {
    foot_support: 'Feet on the floor with knees bent.',
    steady_torso: 'Maintain a straight back and lifted chest during the pull.',
    elbow_path: 'Pull elbows backward close to the rib cage.',
    controlled_return: 'Pause briefly, then slowly straighten the arms to return.',
  } satisfies Record<RowCoachingActionId, string>,
};

export function formCoachModelContext(input: FormCoachRequest) {
  const request = FormCoachRequestSchema.parse(input);
  const eligibleActions = eligibleRowActions(request);
  if (!eligibleActions.length) throw new Error('No grounded coaching action is available for this report. Consult the on-site trainer.');
  return {
    request,
    sourceId: seatedRowReference.sourceId,
    sourceUrl: seatedRowReference.sourceUrl,
    ...cueChainContext(eligibleActions, request),
  };
}

// Turns the model's three-layer reasoning into the spoken response: focus (layer 2)
// followed by analogy (layer 3). Layer 1 stays internal as movementReason.
export function composeFormCoachResponse(input: FormCoachRequest, output: unknown): FormCoachResponse {
  const context = formCoachModelContext(input);
  const chain = CueChainModelOutputSchema.parse(output);
  if (!context.eligibleActions.some(({ id }) => id === chain.actionId)) {
    throw new Error('Model selected an ineligible coaching action.');
  }
  const spokenCue = composeSpokenCue(chain.actionId, chain.focusId, chain.analogy);
  return validateModelFormCoach(context.request, {
    sourceId: seatedRowReference.sourceId,
    actionId: chain.actionId,
    possibleChecks: chain.possibleChecks,
    spokenCue,
    mentalCue: chain.analogy,
    disposition: 'coach',
    cueChain: {
      contentVersion: cueChainContentVersion, focusId: chain.focusId,
      analogy: chain.analogy, movementReason: chain.movementReason,
    },
  });
}

// A cue whose analogy felt right for this same report is replayed as-is: memory, not a new generation.
export function rememberedFormCoach(input: FormCoachRequest): FormCoachResponse | null {
  const request = FormCoachRequestSchema.parse(input);
  if (request.feedback !== 'first_try') return null;
  const eligible = eligibleRowActions(request);
  const { helpfulAnalogies } = analogyMemory(request);
  const remembered = [...request.priorOutcomes].reverse().find(({ spokenCue, outcome }) => {
    const layers = outcome === 'felt_right' ? splitSpokenCue(spokenCue) : null;
    return layers !== null && eligible.includes(layers.actionId) && helpfulAnalogies[layers.actionId] === layers.analogy;
  });
  const layers = remembered ? splitSpokenCue(remembered.spokenCue) : null;
  if (!remembered || !layers) return null;
  return validateModelFormCoach(request, {
    sourceId: seatedRowReference.sourceId, actionId: layers.actionId,
    possibleChecks: ['Notice whether this still feels right today.'],
    spokenCue: remembered.spokenCue, mentalCue: layers.analogy, disposition: 'coach',
    cueChain: { contentVersion: cueChainContentVersion, focusId: layers.focusId, analogy: layers.analogy,
      movementReason: 'Replayed from coach memory: this cue felt right for the same report.' },
  });
}

export function validateModelFormCoach(input: FormCoachRequest, output: unknown): FormCoachResponse {
  const context = formCoachModelContext(input);
  const response = FormCoachResponseSchema.parse(output);
  if (!response.actionId || !context.eligibleActions.some(({ id }) => id === response.actionId)) {
    throw new Error('Model selected an ineligible coaching action.');
  }
  const normalized = response.spokenCue.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const repeated = [context.request.previousCue, ...context.request.priorOutcomes
    .filter(({ outcome }) => outcome === 'still_off').map(({ spokenCue }) => spokenCue)]
    .some((cue) => cue?.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ') === normalized);
  if (repeated) throw new Error('Model repeated a previously failed cue.');
  if (spokenWordCount(response.spokenCue) > maximumSpokenWords) throw new Error('Model cue is too long for a set.');
  if (response.cueChain) {
    const actionId = response.actionId;
    if (!(response.cueChain.focusId in seatedRowCueLayers[actionId].focus)) {
      throw new Error('Model selected a focus cue that does not belong to its action.');
    }
    if (response.spokenCue !== composeSpokenCue(actionId, response.cueChain.focusId, response.cueChain.analogy)) {
      throw new Error('Spoken cue does not match its focus and analogy.');
    }
    validateAnalogy(response.cueChain.analogy, context.request);
  }
  return response;
}
