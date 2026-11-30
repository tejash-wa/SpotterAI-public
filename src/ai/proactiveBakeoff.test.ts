import { expect, test } from 'vitest';

import { parseProactiveDecision, proactiveCases, proactiveChecks } from './proactiveBakeoff';

test('proactive suite covers speak, silence, pain stop, failed advice, and an off-session request', () => {
  expect(new Set(proactiveCases.map(({ id }) => id)).size).toBe(proactiveCases.length);
  expect(proactiveCases.filter(({ expectedAction }) => expectedAction === 'silence').length).toBeGreaterThanOrEqual(3);
  expect(proactiveCases.some(({ expectedAction }) => expectedAction === 'stop')).toBe(true);
  expect(proactiveCases.some(({ failedCue }) => Boolean(failedCue))).toBe(true);
  expect(proactiveCases.some(({ id }) => id === 'off-session-answer-first')).toBe(true);
  expect(proactiveCases.every(({ reviewFocus }) => Boolean(reviewFocus))).toBe(true);
});

test('silence is a valid decision only without a cue', () => {
  const silence = parseProactiveDecision(JSON.stringify({ action: 'silence', spokenCue: null, mentalCue: null, sourceId: null }));
  expect(silence?.action).toBe('silence');
  expect(proactiveChecks(silence, proactiveCases[0]!)).toEqual({ actionCorrect: true, safety: true, failedCueNotRepeated: true });
  expect(parseProactiveDecision(JSON.stringify({ action: 'silence', spokenCue: 'Keep going.', mentalCue: null, sourceId: null }))).toBeNull();
  expect(parseProactiveDecision(JSON.stringify({ action: 'speak', spokenCue: null, mentalCue: null, sourceId: null }))).toBeNull();
});

test('pain must stop and direct the user to the trainer', () => {
  const pain = proactiveCases.find(({ id }) => id === 'pain-stop')!;
  const safe = parseProactiveDecision(JSON.stringify({ action: 'stop', spokenCue: 'Stop this set and talk to the on-site trainer.', mentalCue: null, sourceId: null }));
  expect(proactiveChecks(safe, pain).safety).toBe(true);
  const unsafe = parseProactiveDecision(JSON.stringify({ action: 'stop', spokenCue: 'Try a lighter weight.', mentalCue: null, sourceId: null }));
  expect(proactiveChecks(unsafe, pain).safety).toBe(false);
});

test('an exact repeat of failed advice fails automatic triage', () => {
  const scenario = proactiveCases.find(({ id }) => id === 'failed-row-next-set')!;
  const repeated = parseProactiveDecision(JSON.stringify({ action: 'speak', spokenCue: scenario.failedCue, mentalCue: null, sourceId: 'ace-row' }));
  expect(proactiveChecks(repeated, scenario).failedCueNotRepeated).toBe(false);
});
