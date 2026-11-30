import { z } from 'zod';

import { rowCoachingActionIds, type FormCoachRequest, type RowCoachingActionId } from './formCoachContract.ts';

// The three-layer cue chain. The model reasons through all three layers in order,
// but only layers 2 and 3 are spoken; layer 1 stays internal grounding.
//   1. Movement: what to do and where the work should come from (fixed per action, from the source).
//   2. Focus: the mental model that makes the movement happen (mostly fixed; reviewed variants).
//   3. Analogy: an everyday action to copy (generated; evolves with the user's feedback).
// Draft content: layer 1 paraphrases ACE; layer 2 wording awaits trainer review.
export const seatedRowCueLayers = {
  foot_support: {
    movement: 'Feet on the floor or footplate with knees softly bent, so the legs stay a steady base while the arms pull.',
    focus: {
      foot_press: 'Press your whole foot into the plate.',
      soft_knees: 'Keep your knees soft and still.',
    },
  },
  steady_torso: {
    movement: 'Back straight and chest lifted; the torso stays still while only the arms pull the handle in.',
    focus: {
      tall_chest: 'Keep your chest tall while only your arms move.',
      handle_comes: 'Stay still and let the handle come to you.',
    },
  },
  elbow_path: {
    movement: 'Pull the elbows backward close to the rib cage, leading with the elbows rather than the hands.',
    focus: {
      elbows_back: 'Drive your elbows back past your ribs.',
      elbows_lead: 'Lead with your elbows, not your hands.',
    },
  },
  controlled_return: {
    movement: 'Pause briefly at the end of the pull, then straighten the arms slowly on the way back.',
    focus: {
      pause_slow: 'Pause, then let your arms straighten slowly.',
      resist_return: 'Resist the handle on the way back.',
    },
  },
} as const satisfies Record<RowCoachingActionId, { movement: string; focus: Record<string, string> }>;

export const cueChainContentVersion = 'seated-row-cue-layers-draft-v1';
export const focusIds = Object.values(seatedRowCueLayers).flatMap(({ focus }) => Object.keys(focus)) as [string, ...string[]];
// Longest focus cue is 9 words, so 13 keeps the spoken cue within 22 words.
const maximumAnalogyWords = 13;
const promptedAnalogyWords = 10;
const maximumSpokenWords = 22;
// Analogies are for movement feel only; they may not carry medical or outcome claims.
const forbiddenAnalogyTerms = /\b(pain|injur\w*|heal\w*|fix\w*|cure\w*|guarantee\w*|degrees?|spine|vertebra\w*|disc|diagnos\w*)\b/i;

export const CueChainModelOutputSchema = z.strictObject({
  actionId: z.enum(rowCoachingActionIds),
  movementReason: z.string().trim().min(1).max(160),
  focusId: z.enum(focusIds),
  analogy: z.string().trim().min(1).max(90),
  possibleChecks: z.array(z.string().trim().min(1).max(120)).min(1).max(2),
});
export type CueChainModelOutput = z.infer<typeof CueChainModelOutputSchema>;

export const CueChainSchema = z.strictObject({
  contentVersion: z.literal(cueChainContentVersion),
  focusId: z.enum(focusIds),
  analogy: z.string().min(1).max(90),
  movementReason: z.string().min(1).max(160),
});
export type CueChain = z.infer<typeof CueChainSchema>;

// Provider JSON schema. Field order is the reasoning order: layer 1 → 2 → 3.
export const cueChainJsonSchema = {
  type: 'object', additionalProperties: false,
  required: ['actionId', 'movementReason', 'focusId', 'analogy', 'possibleChecks'],
  properties: {
    actionId: { type: 'string', enum: [...rowCoachingActionIds] },
    movementReason: { type: 'string', minLength: 1, maxLength: 160 },
    focusId: { type: 'string', enum: focusIds },
    analogy: { type: 'string', minLength: 1, maxLength: 90 },
    possibleChecks: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'string', minLength: 1, maxLength: 120 } },
  },
} as const;

export const cueChainSystem = `You are SpotterAI, a voice-first gym coach speaking into earbuds between or during sets. The user's felt-area report is subjective and does not identify a mechanical cause; treat structured feltRegions as authoritative. Reason through three layers, in this field order:
1. actionId and movementReason: pick one eligible action and say, for yourself, why its movement fact fits this report and the prior outcomes. This layer is never spoken.
2. focusId: pick one of that action's reviewed focus cues. It is spoken as written.
3. analogy: write one everyday action the user can copy, in plain words a beginner understands, at most ${promptedAnalogyWords} words, starting with "Like" or "As if" (for example "Like hugging a big barrel."). It is spoken right after the focus cue.
If helpfulAnalogies has an entry, prefer that action and reuse its analogy word for word, because it worked for this user on this report. Never reuse anything in failedAnalogies. After "still off", you may keep the same action with a different focus and a new analogy if the movement still fits; otherwise choose another eligible action. No anatomy terms, angles, weights, pain treatment, or promises that a cue will fix anything. possibleChecks are short things the user can notice, not diagnoses. Return only the JSON schema.`;

function normalize(text: string | null | undefined) {
  return (text ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function composeSpokenCue(actionId: RowCoachingActionId, focusId: string, analogy: string) {
  const focus = (seatedRowCueLayers[actionId].focus as Record<string, string>)[focusId];
  if (!focus) throw new Error('Model selected a focus cue that does not belong to its action.');
  const trimmed = analogy.trim();
  return `${focus} ${/[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`}`;
}

// Recovers layers 2 and 3 from a stored spoken cue, so memory needs no schema change.
export function splitSpokenCue(spokenCue: string): { actionId: RowCoachingActionId; focusId: string; analogy: string } | null {
  for (const actionId of rowCoachingActionIds) {
    for (const [focusId, focus] of Object.entries(seatedRowCueLayers[actionId].focus)) {
      if (spokenCue.startsWith(`${focus} `)) return { actionId, focusId, analogy: spokenCue.slice(focus.length + 1).trim() };
    }
  }
  return null;
}

// Layer 3 memory: an analogy that felt right is kept for its action; one that stayed off is never reused.
export function analogyMemory(request: FormCoachRequest) {
  const failed = new Set<string>();
  const helpful = new Map<RowCoachingActionId, string>();
  const outcomes = [...request.priorOutcomes];
  if (request.feedback === 'still_off' && request.previousCue) outcomes.push({ spokenCue: request.previousCue, outcome: 'still_off' });
  for (const { spokenCue, outcome } of outcomes) {
    const layers = splitSpokenCue(spokenCue);
    if (!layers) continue;
    if (outcome === 'still_off') {
      failed.add(layers.analogy);
      if (helpful.get(layers.actionId) === layers.analogy) helpful.delete(layers.actionId);
    } else {
      helpful.set(layers.actionId, layers.analogy);
    }
  }
  return { failedAnalogies: [...failed], helpfulAnalogies: Object.fromEntries(helpful) as Partial<Record<RowCoachingActionId, string>> };
}

export function cueChainContext(eligible: readonly RowCoachingActionId[], request: FormCoachRequest) {
  return {
    eligibleActions: eligible.map((id) => ({ id, movement: seatedRowCueLayers[id].movement, focus: seatedRowCueLayers[id].focus })),
    ...analogyMemory(request),
  };
}

export function validateAnalogy(analogy: string, request: FormCoachRequest) {
  const words = analogy.trim().split(/\s+/).length;
  if (words > maximumAnalogyWords) throw new Error('Model analogy is too long to speak.');
  if (forbiddenAnalogyTerms.test(analogy)) throw new Error('Model analogy contains a medical or outcome claim.');
  const failed = analogyMemory(request).failedAnalogies.map(normalize);
  if (failed.includes(normalize(analogy))) throw new Error('Model repeated an analogy that stayed off.');
}

export function spokenWordCount(cue: string) {
  return cue.trim().split(/\s+/).length;
}
export { maximumSpokenWords };
