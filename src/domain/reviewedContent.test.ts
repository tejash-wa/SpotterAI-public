import { describe, expect, it } from 'vitest';

import { approvedGuidance, ReviewedContentSchema } from './reviewedContent';

const cue = {
  id: 'pec-fly-control',
  version: 1,
  exerciseId: 'seated-pec-fly',
  evidence: [{ title: 'Exercise reference', url: 'https://example.org/exercise', type: 'exercise_reference' }],
  confidenceNote: 'General setup guidance; adapt to the individual.',
  safetyScope: 'non_diagnostic',
  review: { status: 'approved', reviewedBy: 'reviewer', reviewerQualification: 'fitness professional', reviewedAt: '2026-11-03T00:00:00Z' },
  kind: 'coaching_cue',
  spokenCue: 'Move with control.',
  intendedAction: 'Use a controlled repetition.',
};

describe('reviewed guidance gate', () => {
  it('accepts versioned, evidenced, reviewed content', () => {
    expect(approvedGuidance(cue)?.id).toBe('pec-fly-control');
  });

  it('keeps drafts and unevidenced content out of guidance', () => {
    expect(approvedGuidance({ ...cue, review: { status: 'draft' } })).toBeNull();
    expect(approvedGuidance({ ...cue, evidence: [] })).toBeNull();
    expect(approvedGuidance({ ...cue, review: { status: 'approved' } })).toBeNull();
    expect(approvedGuidance({ ...cue, safetyScope: 'diagnostic' })).toBeNull();
  });

  it('rejects inverted setup ranges', () => {
    expect(ReviewedContentSchema.safeParse({ ...cue, kind: 'setup_range', lower: 110, upper: 40, unit: 'degrees', context: 'Example only' }).success).toBe(false);
  });
});
