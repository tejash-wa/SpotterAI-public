import { expect, test } from 'vitest';

import { summarizeFormCheckAttempts, type FormCheckHistoryEvent } from './formCheckHistory';

test('recent tries keep the reported region and explicit outcome per cue', () => {
  const base = { concernId: 'check-1', exerciseId: 'seated-cable-row', sessionId: 'chest-1', setNumber: 1 };
  const events: FormCheckHistoryEvent[] = [
    { ...base, kind: 'reported', target: 'lats', feltRegions: [{ muscle: 'lower_back', side: 'center', view: 'back' }], atMs: 1 },
    { ...base, kind: 'cue_presented', attemptNumber: 1, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Keep the torso steady.', atMs: 2 },
    { ...base, kind: 'feedback', attemptNumber: 1, outcome: 'still_off', atMs: 3 },
    { ...base, kind: 'cue_presented', attemptNumber: 2, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Plant your feet.',
      mentalCue: 'Build a steady base.', context: { equipment: 'Cable row station', setupId: 'pin-7' }, atMs: 4 },
    { ...base, kind: 'feedback', attemptNumber: 2, outcome: 'felt_right', atMs: 5 },
    { ...base, kind: 'cue_presented', attemptNumber: 3, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Return slowly.', atMs: 6 },
    { ...base, kind: 'feedback', attemptNumber: 3, outcome: 'pain', atMs: 7 },
  ];
  expect(summarizeFormCheckAttempts(events)).toMatchObject([
    { attemptNumber: 1, origin: 'performed_set', target: 'lats', outcome: 'still_off', sessionId: 'chest-1', setNumber: 1,
      sourceId: 'ace-seated-row-draft-v1', contentVersion: 'ace-seated-row-draft-v1', feltRegions: [{ muscle: 'lower_back' }] },
    { attemptNumber: 2, origin: 'performed_set', target: 'lats', outcome: 'felt_right', sessionId: 'chest-1', setNumber: 1,
      sourceId: 'ace-seated-row-draft-v1', contentVersion: 'ace-seated-row-draft-v1', feltRegions: [{ muscle: 'lower_back' }],
      mentalCue: 'Build a steady base.', context: { equipment: 'Cable row station', setupId: 'pin-7' } },
    { attemptNumber: 3, origin: 'performed_set', target: 'lats', outcome: 'pain', sessionId: 'chest-1', setNumber: 1,
      sourceId: 'ace-seated-row-draft-v1', feltRegions: [{ muscle: 'lower_back' }] },
  ]);
});

test('explicit synthetic origin overrides a set-shaped identifier', () => {
  const base = { concernId: 'evaluation-check', exerciseId: 'seated-cable-row', sessionId: 'fixture-session', setNumber: 1,
    origin: 'synthetic' as const };
  const events: FormCheckHistoryEvent[] = [
    { ...base, kind: 'reported', target: 'lats', feltRegions: [{ muscle: 'lower_back', side: 'center', view: 'back' }], atMs: 1 },
    { ...base, kind: 'cue_presented', attemptNumber: 1, sourceId: 'fixture-v1', contentVersion: '1', modelId: 'fixture',
      spokenCue: 'Fixture cue.', atMs: 2 },
    { ...base, kind: 'feedback', attemptNumber: 1, outcome: 'felt_right', atMs: 3 },
  ];
  expect(summarizeFormCheckAttempts(events)).toMatchObject([
    { origin: 'synthetic', sourceId: 'fixture-v1', contentVersion: '1', modelId: 'fixture', outcome: 'felt_right',
      mentalCue: null, context: null },
  ]);
});

test('feedback after resuming a parked concern does not relabel a cue from another session', () => {
  const base = { concernId: 'old-row-check', exerciseId: 'seated-cable-row' };
  const events: FormCheckHistoryEvent[] = [
    { ...base, kind: 'reported', target: 'lats', feltRegions: [{ muscle: 'lower_back', side: 'center', view: 'back' }], sessionId: null, setNumber: null, atMs: 1 },
    { ...base, kind: 'cue_presented', attemptNumber: 1, sourceId: 'ace-seated-row-draft-v1', spokenCue: 'Keep your torso steady.', sessionId: null, setNumber: null, atMs: 2 },
    { ...base, kind: 'feedback', attemptNumber: 1, outcome: 'felt_right', sessionId: 'workout-row-2', setNumber: 1, atMs: 3 },
  ];
  expect(summarizeFormCheckAttempts(events)).toMatchObject([
    { sessionId: null, setNumber: null, outcome: 'awaiting_feedback' },
  ]);
});
