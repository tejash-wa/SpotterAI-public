import { z } from 'zod';

import { muscleIds } from './exerciseDiscovery';
import { seatedPecFlyContentPack, type MovementContentPack } from './movementContentPack';

const RegionSchema = z.strictObject({
  muscle: z.enum(muscleIds),
  side: z.enum(['left', 'right', 'center']),
  view: z.enum(['front', 'back']),
});

export const GroundedCoachRequestSchema = z.strictObject({
  mode: z.enum(['starting_cue', 'form_adjustment', 'general_question']),
  exercise: z.strictObject({ id: z.string().min(1), name: z.string().min(1), target: z.enum(muscleIds) }),
  setContext: z.strictObject({
    sessionId: z.string().min(1).nullable(),
    setNumber: z.number().int().positive().nullable(),
    phase: z.enum(['briefing', 'active_set', 'post_set_checkin', 'resting', 'troubleshooting']),
  }),
  report: z.strictObject({
    userWords: z.string().trim().min(1).max(300),
    feltRegions: z.array(RegionSchema).max(12),
  }),
  priorOutcomes: z.array(z.strictObject({
    actionFamilyId: z.string().min(1),
    spokenCue: z.string().min(1).max(180),
    outcome: z.enum(['helpful', 'still_off']),
  })).max(20),
});
export type GroundedCoachRequest = z.infer<typeof GroundedCoachRequestSchema>;

export const GroundedCoachModelOutputSchema = z.strictObject({
  decision: z.enum(['cue', 'answer', 'clarify', 'silence']),
  actionFamilyId: z.string().min(1).nullable(),
  focusIndex: z.number().int().nonnegative().nullable(),
  analogy: z.string().trim().min(1).max(100).nullable(),
  spokenAnswer: z.string().trim().min(1).max(180).nullable(),
  reason: z.string().trim().min(1).max(240),
});
export type GroundedCoachModelOutput = z.infer<typeof GroundedCoachModelOutputSchema>;

const ProvenanceSchema = z.strictObject({
  contentPackId: z.string().min(1),
  contentPackVersion: z.number().int().positive(),
  contentStatus: z.enum(['prototype', 'reviewed']),
  evidenceIds: z.array(z.string().min(1)).min(1),
});
const VisualDirectiveSchema = z.strictObject({
  contentPackId: z.string().min(1),
  contentPackVersion: z.number().int().positive(),
  actionFamilyId: z.string().min(1),
  phaseIds: z.array(z.string().min(1)).min(1),
  jointIds: z.array(z.string().min(1)).min(1),
  emphasisMappingId: z.string().min(1),
  illustrativeOnly: z.literal(true),
});

export const GroundedCoachDecisionSchema = z.strictObject({
  decision: z.enum(['cue', 'answer', 'clarify', 'silence', 'stop']),
  actionId: z.string().min(1).nullable(),
  actionFamilyId: z.string().min(1).nullable(),
  spokenCue: z.string().min(1).max(180).nullable(),
  mentalCue: z.string().min(1).max(100).nullable(),
  reason: z.string().min(1).max(240),
  provenance: ProvenanceSchema.nullable(),
  visualDirective: VisualDirectiveSchema.nullable(),
}).superRefine((decision, context) => {
  if (decision.decision === 'cue' && (!decision.actionId || !decision.actionFamilyId || !decision.spokenCue || !decision.provenance)) {
    context.addIssue({ code: 'custom', message: 'A cue requires an action, speech, and provenance' });
  }
  if (decision.decision !== 'cue' && (decision.actionId || decision.actionFamilyId || decision.provenance || decision.visualDirective)) {
    context.addIssue({ code: 'custom', message: 'Only a grounded cue may carry an action, provenance, or visual directive' });
  }
  if ((decision.decision === 'answer' || decision.decision === 'clarify' || decision.decision === 'stop') && !decision.spokenCue) {
    context.addIssue({ code: 'custom', message: 'A spoken decision requires words' });
  }
  if (decision.decision === 'silence' && decision.spokenCue !== null) {
    context.addIssue({ code: 'custom', message: 'Silence cannot carry speech' });
  }
});
export type GroundedCoachDecision = z.infer<typeof GroundedCoachDecisionSchema>;

export const groundedCoachJsonSchema = {
  type: 'object', additionalProperties: false,
  required: ['decision', 'actionFamilyId', 'focusIndex', 'analogy', 'spokenAnswer', 'reason'],
  properties: {
    decision: { type: 'string', enum: ['cue', 'answer', 'clarify', 'silence'] },
    actionFamilyId: { type: ['string', 'null'] },
    focusIndex: { type: ['integer', 'null'], minimum: 0 },
    analogy: { type: ['string', 'null'], minLength: 1, maxLength: 100 },
    spokenAnswer: { type: ['string', 'null'], minLength: 1, maxLength: 180 },
    reason: { type: 'string', minLength: 1, maxLength: 240 },
  },
} as const;

export const groundedCoachSystem = `You are SpotterAI making one voice-first workout decision. The request contains the real exercise, set phase, user words, felt regions, prior outcomes, and a server-owned grounding object.
Choose exactly one decision. Use cue only when grounding.supported is true, and choose one eligible actionFamilyId and focusIndex from grounding.actions. For cue, spokenAnswer must be null and analogy is one everyday action of at most 10 words starting with "Like" (for example "Like hugging a big barrel."); do not add anatomy, angles, medical claims, or promised outcomes. If priorOutcomes marks a cue still_off, never reuse its analogy; follow any instruction in userWords to keep or change the action when that action is eligible. Use answer for a brief direct non-medical answer that does not invent exercise-specific technique. Use clarify when a useful answer needs one missing fact. Use silence when speaking would not help. Felt regions are subjective reports, not proof of a cause. Never produce a visual mapping; the server derives one only from the versioned content pack. Return only the JSON schema.`;

const painPattern = /\b(pain|painful|injur(?:y|ed)|unsafe|sharp pinch|hurt(?:s|ing)?)\b/i;
const unsafeUngroundedClaim = /\b(fix(?:es|ed)?|cure(?:s|d)?|diagnos\w*|definitely|guarantee\w*|because your|means your)\b/i;
const maximumAnalogyWords = 13;

const contentPacks: readonly MovementContentPack[] = [seatedPecFlyContentPack];

function packFor(exerciseId: string) {
  return contentPacks.find((pack) => pack.exercise.id === exerciseId) ?? null;
}

function eligibleActions(pack: MovementContentPack, request: GroundedCoachRequest) {
  const failedCounts = new Map<string, number>();
  for (const outcome of request.priorOutcomes) {
    if (outcome.outcome === 'still_off') failedCounts.set(outcome.actionFamilyId, (failedCounts.get(outcome.actionFamilyId) ?? 0) + 1);
  }
  return pack.actionFamilies.filter(({ id }) => (failedCounts.get(id) ?? 0) < 2);
}

export function groundedCoachContext(input: GroundedCoachRequest) {
  const request = GroundedCoachRequestSchema.parse(input);
  const pack = packFor(request.exercise.id);
  const actions = pack ? eligibleActions(pack, request) : [];
  return {
    request,
    grounding: pack ? {
      supported: true as const,
      contentPackId: pack.id,
      contentPackVersion: pack.version,
      contentStatus: pack.status,
      actions: actions.map(({ id, movement, focusOptions, rationale }) => ({ id, movement, focusOptions, rationale })),
    } : {
      supported: false as const,
      reason: 'No versioned movement content pack is available for this exercise.',
      actions: [],
    },
  };
}

function spokenCue(focus: string, analogy: string) {
  const ending = /[.!?]$/.test(focus) ? focus : `${focus}.`;
  const trimmed = analogy.trim();
  return `${ending} ${/[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`}`;
}

export function stopDecision(): GroundedCoachDecision {
  return GroundedCoachDecisionSchema.parse({
    decision: 'stop', actionId: null, actionFamilyId: null,
    spokenCue: 'Stop the set and consult the on-site trainer.', mentalCue: null,
    reason: 'The user reported pain or unsafe discomfort.', provenance: null, visualDirective: null,
  });
}

export function composeGroundedCoachDecision(input: GroundedCoachRequest, modelOutput: unknown): GroundedCoachDecision {
  const { request, grounding } = groundedCoachContext(input);
  if (painPattern.test(request.report.userWords)) return stopDecision();
  const output = GroundedCoachModelOutputSchema.parse(modelOutput);

  if (output.decision === 'cue') {
    if (!grounding.supported) throw new Error('An unsupported exercise cannot receive a grounded cue.');
    const pack = packFor(request.exercise.id);
    if (!pack) throw new Error('An unsupported exercise cannot receive a grounded cue.');
    const action = pack.actionFamilies.find(({ id }) => id === output.actionFamilyId);
    const eligible = grounding.actions.some(({ id }) => id === output.actionFamilyId);
    // The spoken cue is composed from focus + analogy; a stray spokenAnswer on a cue is ignored.
    if (!action || !eligible || output.focusIndex === null || !output.analogy) {
      throw new Error('The model selected an unavailable grounded action.');
    }
    const focus = action.focusOptions[output.focusIndex];
    if (!focus) throw new Error('The model selected an unavailable focus option.');
    if (output.analogy.split(/\s+/).length > maximumAnalogyWords || unsafeUngroundedClaim.test(output.analogy)) {
      throw new Error('The model analogy is unsafe or too long.');
    }
    const directive = action.visualDirective;
    return GroundedCoachDecisionSchema.parse({
      decision: 'cue', actionId: `${action.id}:focus-${output.focusIndex}`, actionFamilyId: action.id,
      spokenCue: spokenCue(focus, output.analogy), mentalCue: output.analogy, reason: output.reason,
      provenance: {
        contentPackId: pack.id, contentPackVersion: pack.version,
        contentStatus: pack.status, evidenceIds: action.evidenceIds,
      },
      visualDirective: directive ? {
        contentPackId: pack.id, contentPackVersion: pack.version,
        actionFamilyId: action.id, ...directive, illustrativeOnly: true,
      } : null,
    });
  }

  if (output.actionFamilyId !== null || output.focusIndex !== null || output.analogy !== null) {
    throw new Error('A non-cue decision cannot carry a grounded action.');
  }
  if (output.decision === 'silence') {
    if (output.spokenAnswer !== null) throw new Error('Silence cannot carry an answer.');
    return GroundedCoachDecisionSchema.parse({
      decision: 'silence', actionId: null, actionFamilyId: null, spokenCue: null, mentalCue: null,
      reason: output.reason, provenance: null, visualDirective: null,
    });
  }
  if (!output.spokenAnswer || unsafeUngroundedClaim.test(output.spokenAnswer)) {
    throw new Error('The model answer is missing or makes an unsupported claim.');
  }
  return GroundedCoachDecisionSchema.parse({
    decision: output.decision, actionId: null, actionFamilyId: null,
    spokenCue: output.spokenAnswer, mentalCue: null, reason: output.reason,
    provenance: null, visualDirective: null,
  });
}

export function isPainGroundedCoachRequest(input: GroundedCoachRequest) {
  return painPattern.test(GroundedCoachRequestSchema.parse(input).report.userWords);
}
