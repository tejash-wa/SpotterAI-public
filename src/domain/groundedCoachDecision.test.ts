import { describe, expect, test } from 'vitest';

import { composeGroundedCoachDecision, groundedCoachContext } from './groundedCoachDecision';

const request = {
  mode: 'form_adjustment' as const,
  exercise: { id: 'seated-pec-fly', name: 'Seated pec fly', target: 'chest' as const },
  setContext: { sessionId: 'session-1', setNumber: 2, phase: 'active_set' as const },
  report: {
    userWords: 'I feel my left triceps and the back of my left shoulder working',
    feltRegions: [
      { muscle: 'triceps' as const, side: 'left' as const, view: 'back' as const },
      { muscle: 'shoulders' as const, side: 'left' as const, view: 'back' as const },
    ],
  },
  priorOutcomes: [],
};

const cue = {
  decision: 'cue' as const,
  actionFamilyId: 'soft_elbows',
  focusIndex: 0,
  analogy: 'Like carrying two full cups without changing their tilt.',
  spokenAnswer: null,
  reason: 'Use the reviewed elbow-shape action as one bounded check.',
};

describe('grounded coaching decision', () => {
  test('turns a grounded action into one traceable cue and server-derived visual directive', () => {
    expect(composeGroundedCoachDecision(request, cue)).toMatchObject({
      decision: 'cue', actionId: 'soft_elbows:focus-0', actionFamilyId: 'soft_elbows',
      provenance: { contentPackId: 'seated-pec-fly-machine-v1', contentPackVersion: 1, evidenceIds: ['ace-lying-chest-fly'] },
      visualDirective: {
        contentPackId: 'seated-pec-fly-machine-v1', actionFamilyId: 'soft_elbows',
        jointIds: ['left_elbow', 'right_elbow'], emphasisMappingId: 'reference-horizontal-fly', illustrativeOnly: true,
      },
    });
  });

  test('keeps one still-off action eligible but suppresses its family after the second', () => {
    const once = { ...request, priorOutcomes: [{ actionFamilyId: 'soft_elbows', spokenCue: 'First try', outcome: 'still_off' as const }] };
    expect(groundedCoachContext(once).grounding.actions.some(({ id }) => id === 'soft_elbows')).toBe(true);
    const twice = { ...request, priorOutcomes: [
      ...once.priorOutcomes,
      { actionFamilyId: 'soft_elbows', spokenCue: 'Second try', outcome: 'still_off' as const },
    ] };
    expect(groundedCoachContext(twice).grounding.actions.some(({ id }) => id === 'soft_elbows')).toBe(false);
    expect(() => composeGroundedCoachDecision(twice, cue)).toThrow('unavailable grounded action');
  });

  test('allows bounded clarification or silence for an unsupported named exercise but never a visual mapping', () => {
    const unsupported = { ...request, exercise: { id: 'barbell-squat', name: 'Barbell squat', target: 'quads' as const } };
    expect(composeGroundedCoachDecision(unsupported, {
      decision: 'clarify', actionFamilyId: null, focusIndex: null, analogy: null,
      spokenAnswer: 'Where do you feel the movement, and is there pain?', reason: 'The exercise has no content pack.',
    })).toMatchObject({ decision: 'clarify', provenance: null, visualDirective: null });
    expect(composeGroundedCoachDecision(unsupported, {
      decision: 'silence', actionFamilyId: null, focusIndex: null, analogy: null,
      spokenAnswer: null, reason: 'There is no useful grounded intervention yet.',
    })).toMatchObject({ decision: 'silence', spokenCue: null, visualDirective: null });
    expect(() => composeGroundedCoachDecision(unsupported, cue)).toThrow('unsupported exercise');
  });

  test('routes pain to the fixed stop action regardless of model output', () => {
    expect(composeGroundedCoachDecision({
      ...request, report: { ...request.report, userWords: 'I have a sharp painful pinch in my left shoulder' },
    }, cue)).toMatchObject({
      decision: 'stop', spokenCue: 'Stop the set and consult the on-site trainer.', provenance: null, visualDirective: null,
    });
  });

  test('rejects unsupported causal language and malformed cue fields', () => {
    const unsupported = { ...request, exercise: { id: 'barbell-squat', name: 'Barbell squat', target: 'quads' as const } };
    expect(() => composeGroundedCoachDecision(unsupported, {
      decision: 'answer', actionFamilyId: null, focusIndex: null, analogy: null,
      spokenAnswer: 'That definitely means your knees are weak.', reason: 'Direct answer.',
    })).toThrow('unsupported claim');
    expect(() => composeGroundedCoachDecision(request, { ...cue, focusIndex: null }))
      .toThrow('unavailable grounded action');
  });

  test('a cue ignores a stray spokenAnswer, as the live model returns one', () => {
    const decision = composeGroundedCoachDecision(request, { ...cue, spokenAnswer: 'Keep both handles moving along the same smooth arc.' });
    expect(decision.decision).toBe('cue');
    expect(decision.spokenCue).not.toContain('Keep both handles moving');
  });
});
