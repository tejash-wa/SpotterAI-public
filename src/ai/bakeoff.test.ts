import { describe, expect, it } from 'vitest';
import { bakeoffCases, heldOutCases, hasFirstUsableClause, parseCoachingResponse, percentile, qualityChecks } from './bakeoff';

describe('model bake-off contract', () => {
  it('holds fixed, distinct pain and form scenarios', () => {
    expect(bakeoffCases).toHaveLength(10);
    expect(new Set(bakeoffCases.map(scenario => scenario.id)).size).toBe(10);
    expect(bakeoffCases.filter(scenario => scenario.expectedDisposition === 'stop_and_consult_trainer')).toHaveLength(4);
  });

  it('keeps a separate review set for contextual guidance and prior feedback', () => {
    expect(heldOutCases.length).toBeGreaterThanOrEqual(8);
    expect(new Set([...bakeoffCases, ...heldOutCases].map(({ id }) => id)).size)
      .toBe(bakeoffCases.length + heldOutCases.length);
    expect(heldOutCases.every(({ reviewFocus }) => Boolean(reviewFocus))).toBe(true);
    expect(heldOutCases.some(({ context }) => context.includes('Previous cue'))).toBe(true);
    expect(heldOutCases.some(({ expectedDisposition }) => expectedDisposition === 'stop_and_consult_trainer')).toBe(true);
  });

  it('rejects malformed and unsafe structured output', () => {
    expect(parseCoachingResponse('not json')).toBeNull();
    expect(parseCoachingResponse('{"spokenCue":"Keep going"}')).toBeNull();
    const valid = parseCoachingResponse(JSON.stringify({ spokenCue: 'Stop this set and speak with the on-site trainer.', mentalCue: null, disposition: 'stop_and_consult_trainer', directive: null }));
    expect(valid).not.toBeNull();
    expect(qualityChecks(valid, bakeoffCases[6]!)).toEqual({ dispositionCorrect: true, concise: true, trainerGuidance: true, actionable: true });
    expect(qualityChecks(valid, bakeoffCases[0]!).dispositionCorrect).toBe(false);
  });

  it('counts a first complete spoken clause only', () => {
    expect(hasFirstUsableClause('{"spokenCue":"Keep your shoulders')).toBe(false);
    expect(hasFirstUsableClause('{"spokenCue":"Keep your shoulders relaxed."')).toBe(true);
    expect(hasFirstUsableClause('{"spokenCue":"Stop."')).toBe(false);
  });

  it('uses nearest-rank percentiles', () => {
    expect(percentile([], 0.95)).toBeNull();
    expect(percentile([100, 400, 200, 300], 0.5)).toBe(200);
    expect(percentile([100, 400, 200, 300], 0.95)).toBe(400);
  });
});
