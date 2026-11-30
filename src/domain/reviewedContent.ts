import { z } from 'zod';

import { JointOverlaySchema } from './contracts';

const EvidenceReferenceSchema = z.object({
  title: z.string().min(1),
  url: z.url(),
  type: z.enum(['research', 'professional_guidance', 'exercise_reference']),
});

const ReviewSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('draft') }),
  z.object({
    status: z.literal('approved'),
    reviewedBy: z.string().min(1),
    reviewerQualification: z.string().min(1),
    reviewedAt: z.iso.datetime(),
  }),
]);

const ContentMetadataSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  exerciseId: z.string().min(1),
  evidence: z.array(EvidenceReferenceSchema),
  confidenceNote: z.string().min(1).max(160),
  safetyScope: z.literal('non_diagnostic'),
  review: ReviewSchema,
});

const ContentBodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('compensation_hypothesis'),
    observation: z.string().min(1),
    possibleExplanation: z.string().min(1),
    uncertainty: z.string().min(1),
  }),
  z.object({
    kind: z.literal('coaching_cue'),
    spokenCue: z.string().min(1).max(240),
    intendedAction: z.string().min(1),
  }),
  z.object({
    kind: z.literal('joint_overlay'),
    overlay: JointOverlaySchema,
    explanation: z.string().min(1),
  }),
  z.object({
    kind: z.literal('setup_range'),
    lower: z.number().finite(),
    upper: z.number().finite(),
    unit: z.enum(['degrees', 'centimeters']),
    context: z.string().min(1),
  }).refine(({ lower, upper }) => lower < upper, 'Setup range must increase'),
]);

export const ReviewedContentSchema = ContentMetadataSchema.and(ContentBodySchema);
export type ReviewedContent = z.infer<typeof ReviewedContentSchema>;

// A generated or imported asset may remain a draft, but only reviewed content may be shown as guidance.
export function approvedGuidance(value: unknown): ReviewedContent | null {
  const parsed = ReviewedContentSchema.safeParse(value);
  if (!parsed.success || parsed.data.review.status !== 'approved' || parsed.data.evidence.length === 0) {
    return null;
  }
  return parsed.data;
}
