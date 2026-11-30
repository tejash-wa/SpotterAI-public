import { describe, expect, it } from 'vitest';

import { beginFormCheck, newFormConcern, receiveFormCue, resolveFormConcern, retryFormConcern, stopFormConcernForPain, withFeltRegions, withFormConcernWords } from './formConcernLoop';
import { FormCoachResponseSchema } from './formCoachContract';

const lowerBack = { muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const };
const cue = { sourceId: 'ace-seated-row-draft-v1' as const, possibleChecks: ['Check your seated position.'], spokenCue: 'Try one controlled row.', mentalCue: 'Lead with your elbows.', disposition: 'coach' as const };

describe('form concern retry loop', () => {
  it('requires a felt region and explicit success to resolve', () => {
    const empty = newFormConcern('check-1');
    expect(beginFormCheck(empty)).toBe(empty);
    const selected = withFeltRegions(empty, [lowerBack]);
    const checking = beginFormCheck(selected);
    expect(beginFormCheck(checking)).toBe(checking);
    const trying = receiveFormCue(checking, cue);
    expect(trying).toMatchObject({ stage: 'trying', attempts: 1, feltRegions: [lowerBack] });
    expect(retryFormConcern(trying)).toMatchObject({ stage: 'selecting', attempts: 1, feltRegions: [lowerBack] });
    expect(resolveFormConcern(trying).stage).toBe('resolved');
  });

  it('rejects a pain disposition on the non-pain form route', () => {
    expect(() => FormCoachResponseSchema.parse({ ...cue, disposition: 'stop_and_consult_trainer' })).toThrow();
  });

  it('stops further form cues after pain', () => {
    const selected = withFormConcernWords(withFeltRegions(newFormConcern('check-2'), [lowerBack]), 'I have sharp pain');
    const stopped = stopFormConcernForPain(selected);
    expect(stopped).toMatchObject({ userWords: 'I have sharp pain', feltRegions: [lowerBack] });
    expect(beginFormCheck(stopped)).toBe(stopped);
    expect(withFeltRegions(stopped, [])).toBe(stopped);
  });

  it('rejects a response with no checks', () => {
    expect(() => FormCoachResponseSchema.parse({ ...cue, possibleChecks: [] })).toThrow();
  });
});
