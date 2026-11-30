import { z } from 'zod';

import { muscleIds } from './exerciseDiscovery';

const MuscleIdSchema = z.enum(muscleIds);
const UnitPointSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const JointPositionSchema = UnitPointSchema.extend({ jointId: z.string().min(1) });
const PhaseLandmarkSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  progress: z.number().min(0).max(1),
  joints: z.array(JointPositionSchema).min(1),
});

const EditableJointSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  mirrorOf: z.string().min(1).nullable(),
  bounds: z.strictObject({
    minX: z.number().min(0).max(1),
    maxX: z.number().min(0).max(1),
    minY: z.number().min(0).max(1),
    maxY: z.number().min(0).max(1),
  }).refine(({ minX, maxX, minY, maxY }) => minX < maxX && minY < maxY, 'Joint bounds must increase'),
});

const EmphasisRegionSchema = z.strictObject({
  regionId: MuscleIdSchema,
  level: z.enum(['primary', 'secondary']),
});

const EmphasisMappingSchema = z.strictObject({
  id: z.string().min(1),
  phaseIds: z.array(z.string().min(1)).min(1),
  maxDistanceFromReference: z.number().positive().max(0.25),
  regions: z.array(EmphasisRegionSchema).min(1),
  explanation: z.string().min(1).max(240),
  evidenceIds: z.array(z.string().min(1)).min(1),
});

const ActionFamilySchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  movement: z.string().min(1).max(180),
  focusOptions: z.array(z.string().min(1).max(100)).min(1),
  rationale: z.string().min(1).max(240),
  evidenceIds: z.array(z.string().min(1)).min(1),
  visualDirective: z.strictObject({
    phaseIds: z.array(z.string().min(1)).min(1),
    jointIds: z.array(z.string().min(1)).min(1),
    emphasisMappingId: z.string().min(1),
  }).nullable(),
});

const EvidenceSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  type: z.enum(['professional_guidance', 'research', 'first_party_artwork']),
  usage: z.enum(['reference_only', 'first_party']),
  rightsNote: z.string().min(1).max(240),
});

export const MovementContentPackSchema = z.strictObject({
  id: z.string().min(1),
  version: z.number().int().positive(),
  status: z.enum(['prototype', 'reviewed']),
  exercise: z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    equipmentId: z.string().min(1),
    equipmentName: z.string().min(1),
    setup: z.array(z.string().min(1).max(180)).min(1),
    setupUnknowns: z.array(z.string().min(1).max(180)),
  }),
  viewpoint: z.enum(['front', 'back', 'side', 'front_oblique']),
  targetRegionIds: z.array(MuscleIdSchema).min(1),
  phases: z.array(PhaseLandmarkSchema).min(2),
  editableJoints: z.array(EditableJointSchema).min(1),
  emphasisMappings: z.array(EmphasisMappingSchema).min(1),
  actionFamilies: z.array(ActionFamilySchema).min(1),
  evidence: z.array(EvidenceSchema).min(1),
  unsupportedCombination: z.strictObject({
    result: z.literal('unknown'),
    message: z.string().min(1).max(180),
  }),
  safety: z.strictObject({
    illustrativeOnly: z.literal(true),
    doesNotSensePressure: z.literal(true),
    doesNotDiagnose: z.literal(true),
    painAction: z.literal('stop_set_and_consult_on_site_trainer'),
  }),
}).superRefine((pack, context) => {
  const phaseIds = new Set(pack.phases.map(({ id }) => id));
  const jointIds = new Set(pack.editableJoints.map(({ id }) => id));
  const evidenceIds = new Set(pack.evidence.map(({ id }) => id));
  const mappingIds = new Set(pack.emphasisMappings.map(({ id }) => id));
  const actionIds = new Set(pack.actionFamilies.map(({ id }) => id));
  if (phaseIds.size !== pack.phases.length) context.addIssue({ code: 'custom', message: 'Phase IDs must be unique', path: ['phases'] });
  if (jointIds.size !== pack.editableJoints.length) context.addIssue({ code: 'custom', message: 'Joint IDs must be unique', path: ['editableJoints'] });
  if (evidenceIds.size !== pack.evidence.length) context.addIssue({ code: 'custom', message: 'Evidence IDs must be unique', path: ['evidence'] });
  if (mappingIds.size !== pack.emphasisMappings.length) context.addIssue({ code: 'custom', message: 'Emphasis mapping IDs must be unique', path: ['emphasisMappings'] });
  if (actionIds.size !== pack.actionFamilies.length) context.addIssue({ code: 'custom', message: 'Action family IDs must be unique', path: ['actionFamilies'] });
  for (const [index, joint] of pack.editableJoints.entries()) {
    if (joint.mirrorOf && (joint.mirrorOf === joint.id || !jointIds.has(joint.mirrorOf))) {
      context.addIssue({ code: 'custom', message: 'Mirrored joints must reference a different known joint', path: ['editableJoints', index, 'mirrorOf'] });
    }
  }
  for (const [index, phase] of pack.phases.entries()) {
    const landmarkIds = new Set(phase.joints.map(({ jointId }) => jointId));
    if (phase.joints.length !== jointIds.size || landmarkIds.size !== phase.joints.length || [...jointIds].some((id) => !landmarkIds.has(id))) {
      context.addIssue({ code: 'custom', message: 'Every phase must define each editable joint exactly once', path: ['phases', index, 'joints'] });
    }
  }
  for (const [index, mapping] of pack.emphasisMappings.entries()) {
    if (mapping.phaseIds.some((id) => !phaseIds.has(id)) || mapping.evidenceIds.some((id) => !evidenceIds.has(id))) {
      context.addIssue({ code: 'custom', message: 'Emphasis mappings must reference known phases and evidence', path: ['emphasisMappings', index] });
    }
  }
  for (const [index, action] of pack.actionFamilies.entries()) {
    if (action.evidenceIds.some((id) => !evidenceIds.has(id))) {
      context.addIssue({ code: 'custom', message: 'Action families must reference known evidence', path: ['actionFamilies', index] });
    }
    if (action.visualDirective && (
      action.visualDirective.phaseIds.some((id) => !phaseIds.has(id)) ||
      action.visualDirective.jointIds.some((id) => !jointIds.has(id)) ||
      !mappingIds.has(action.visualDirective.emphasisMappingId)
    )) {
      context.addIssue({ code: 'custom', message: 'Visual directives must reference known phases, joints, and emphasis mappings', path: ['actionFamilies', index, 'visualDirective'] });
    }
  }
});

export type MovementContentPack = z.infer<typeof MovementContentPackSchema>;

export const PoseEditSchema = z.strictObject({
  phaseId: z.string().min(1),
  joints: z.array(JointPositionSchema).min(1),
}).refine(({ joints }) => new Set(joints.map(({ jointId }) => jointId)).size === joints.length, 'Edited joint IDs must be unique');
export type PoseEdit = z.infer<typeof PoseEditSchema>;

export const EmphasisEvaluationSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('supported'),
    mappingId: z.string().min(1),
    regions: z.array(EmphasisRegionSchema).min(1),
    explanation: z.string().min(1),
  }),
  z.strictObject({ status: z.literal('unknown'), message: z.string().min(1) }),
  z.strictObject({ status: z.literal('constraint_violation'), jointId: z.string().min(1), message: z.string().min(1) }),
]);
export type EmphasisEvaluation = z.infer<typeof EmphasisEvaluationSchema>;

export const ExerciseSignalSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('illustrated_emphasis'), mappingId: z.string().min(1) }),
  z.strictObject({
    kind: z.literal('felt_region'),
    regionId: MuscleIdSchema,
    side: z.enum(['left', 'right', 'center']),
    view: z.enum(['front', 'back']),
  }),
  z.strictObject({ kind: z.literal('pain'), userWords: z.string().min(1).max(240), regionId: MuscleIdSchema.nullable() }),
]);
export type ExerciseSignal = z.infer<typeof ExerciseSignalSchema>;

const ActionOutcomeSchema = z.strictObject({
  actionFamilyId: z.string().min(1),
  outcome: z.enum(['helpful', 'still_off']),
  occurredAtMs: z.number().int().nonnegative(),
});
export type ActionOutcome = z.infer<typeof ActionOutcomeSchema>;

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function evaluatePoseEmphasis(packInput: MovementContentPack, editInput: PoseEdit): EmphasisEvaluation {
  const pack = MovementContentPackSchema.parse(packInput);
  const edit = PoseEditSchema.parse(editInput);
  const phase = pack.phases.find(({ id }) => id === edit.phaseId);
  if (!phase) return { status: 'unknown', message: pack.unsupportedCombination.message };
  const editable = new Map(pack.editableJoints.map((joint) => [joint.id, joint]));
  const reference = new Map(phase.joints.map((joint) => [joint.jointId, joint]));
  let maxDistance = 0;
  for (const position of edit.joints) {
    const joint = editable.get(position.jointId);
    const referencePosition = reference.get(position.jointId);
    if (!joint || !referencePosition) return { status: 'unknown', message: pack.unsupportedCombination.message };
    const { minX, maxX, minY, maxY } = joint.bounds;
    if (position.x < minX || position.x > maxX || position.y < minY || position.y > maxY) {
      return { status: 'constraint_violation', jointId: position.jointId, message: `${joint.label} is outside the illustrative drag area.` };
    }
    maxDistance = Math.max(maxDistance, distance(position, referencePosition));
  }
  const mapping = pack.emphasisMappings.find((candidate) =>
    candidate.phaseIds.includes(phase.id) && maxDistance <= candidate.maxDistanceFromReference);
  return mapping
    ? { status: 'supported', mappingId: mapping.id, regions: mapping.regions, explanation: mapping.explanation }
    : { status: 'unknown', message: pack.unsupportedCombination.message };
}

export function rankActionFamilies(packInput: MovementContentPack, outcomesInput: readonly ActionOutcome[]) {
  const pack = MovementContentPackSchema.parse(packInput);
  const supported = new Set(pack.actionFamilies.map(({ id }) => id));
  const outcomes = outcomesInput.map((outcome) => ActionOutcomeSchema.parse(outcome)).filter(({ actionFamilyId }) => supported.has(actionFamilyId));
  return pack.actionFamilies.map((action, order) => {
    const matching = outcomes.filter(({ actionFamilyId }) => actionFamilyId === action.id);
    const helpful = matching.filter(({ outcome }) => outcome === 'helpful').length;
    const stillOff = matching.length - helpful;
    return { action, score: helpful * 2 - stillOff, latestAtMs: Math.max(-1, ...matching.map(({ occurredAtMs }) => occurredAtMs)), order };
  }).sort((a, b) => b.score - a.score || b.latestAtMs - a.latestAtMs || a.order - b.order).map(({ action, score }) => ({ action, score }));
}

export const seatedPecFlyContentPack = MovementContentPackSchema.parse({
  id: 'seated-pec-fly-machine-v1',
  version: 1,
  status: 'prototype',
  exercise: {
    id: 'seated-pec-fly',
    name: 'Seated pec fly',
    equipmentId: 'selectorized-pec-fly-machine',
    equipmentName: 'Selectorized pec fly machine',
    setup: ['Use the machine instructions and a comfortable, pain-free range.', 'Keep the illustrated repetition controlled rather than forcing an end position.'],
    setupUnknowns: ['Numeric seat height for an individual machine', 'An individual lifter’s safe range of motion'],
  },
  viewpoint: 'front',
  targetRegionIds: ['chest'],
  phases: [
    { id: 'open', label: 'Handles apart', progress: 0, joints: [
      { jointId: 'left_elbow', x: 0.256, y: 0.47 }, { jointId: 'left_wrist', x: 0.163, y: 0.67 },
      { jointId: 'right_elbow', x: 0.744, y: 0.47 }, { jointId: 'right_wrist', x: 0.838, y: 0.67 },
    ] },
    { id: 'moving', label: 'Handles moving', progress: 0.5, joints: [
      { jointId: 'left_elbow', x: 0.35, y: 0.55 }, { jointId: 'left_wrist', x: 0.372, y: 0.72 },
      { jointId: 'right_elbow', x: 0.65, y: 0.55 }, { jointId: 'right_wrist', x: 0.628, y: 0.72 },
    ] },
    { id: 'together', label: 'Handles together', progress: 1, joints: [
      { jointId: 'left_elbow', x: 0.431, y: 0.6 }, { jointId: 'left_wrist', x: 0.475, y: 0.72 },
      { jointId: 'right_elbow', x: 0.569, y: 0.6 }, { jointId: 'right_wrist', x: 0.525, y: 0.72 },
    ] },
  ],
  editableJoints: [
    { id: 'left_elbow', label: 'Left elbow', mirrorOf: 'right_elbow', bounds: { minX: 0.2, maxX: 0.49, minY: 0.35, maxY: 0.75 } },
    { id: 'left_wrist', label: 'Left wrist', mirrorOf: 'right_wrist', bounds: { minX: 0.08, maxX: 0.5, minY: 0.45, maxY: 0.85 } },
    { id: 'right_elbow', label: 'Right elbow', mirrorOf: 'left_elbow', bounds: { minX: 0.51, maxX: 0.8, minY: 0.35, maxY: 0.75 } },
    { id: 'right_wrist', label: 'Right wrist', mirrorOf: 'left_wrist', bounds: { minX: 0.5, maxX: 0.92, minY: 0.45, maxY: 0.85 } },
  ],
  emphasisMappings: [{
    id: 'reference-horizontal-fly',
    phaseIds: ['open', 'moving', 'together'],
    maxDistanceFromReference: 0.035,
    regions: [{ regionId: 'chest', level: 'primary' }, { regionId: 'shoulders', level: 'secondary' }],
    explanation: 'The pose remains close to the reference fly path, illustrated as chest-primary with shoulder involvement. This is not sensed pressure.',
    evidenceIds: ['ace-lying-chest-fly', 'spotter-pec-fly-artwork'],
  }],
  actionFamilies: [
    {
      id: 'controlled_fly_arc', label: 'Controlled fly arc',
      movement: 'Bring the handles inward and return along the illustrated arc with control.',
      focusOptions: ['Guide both handles through the same smooth arc.'],
      rationale: 'A controlled reference path is the bounded movement shown by this lesson; it does not prove an individual muscle sensation.',
      evidenceIds: ['ace-lying-chest-fly', 'spotter-pec-fly-artwork'],
      visualDirective: { phaseIds: ['open', 'moving', 'together'], jointIds: ['left_elbow', 'left_wrist', 'right_elbow', 'right_wrist'], emphasisMappingId: 'reference-horizontal-fly' },
    },
    {
      id: 'soft_elbows', label: 'Soft elbows',
      movement: 'Maintain a small, steady bend at the elbows through the fly.',
      focusOptions: ['Keep the elbow shape quiet while the arms move inward.'],
      rationale: 'The cited fly reference describes maintaining slight elbow flexion during the repetition.',
      evidenceIds: ['ace-lying-chest-fly'],
      visualDirective: { phaseIds: ['open', 'moving', 'together'], jointIds: ['left_elbow', 'right_elbow'], emphasisMappingId: 'reference-horizontal-fly' },
    },
    {
      id: 'neutral_wrists', label: 'Neutral wrists',
      movement: 'Keep each wrist aligned rather than bending it during the repetition.',
      focusOptions: ['Let the forearm and hand move as one line.'],
      rationale: 'The cited fly reference describes maintaining a neutral wrist position.',
      evidenceIds: ['ace-lying-chest-fly'],
      visualDirective: { phaseIds: ['open', 'moving', 'together'], jointIds: ['left_wrist', 'right_wrist'], emphasisMappingId: 'reference-horizontal-fly' },
    },
  ],
  evidence: [
    {
      id: 'ace-lying-chest-fly', title: 'ACE Lying Chest Fly exercise reference',
      url: 'https://www.acefitness.org/resources/everyone/exercise-library/21/lying-chest-fly/',
      type: 'professional_guidance', usage: 'reference_only',
      rightsNote: 'Paraphrased movement facts only; no ACE text or artwork is redistributed.',
    },
    {
      id: 'spotter-pec-fly-artwork', title: 'SpotterAI original seated pec fly storyboard',
      url: 'https://github.com/tejash-wa/SpotterAI', type: 'first_party_artwork', usage: 'first_party',
      rightsNote: 'Original repository-owned geometry; illustrative rather than anatomically measured.',
    },
  ],
  unsupportedCombination: {
    result: 'unknown',
    message: 'This edited pose has no supported emphasis mapping yet. Compare with the reference or reset the edit.',
  },
  safety: {
    illustrativeOnly: true,
    doesNotSensePressure: true,
    doesNotDiagnose: true,
    painAction: 'stop_set_and_consult_on_site_trainer',
  },
});
