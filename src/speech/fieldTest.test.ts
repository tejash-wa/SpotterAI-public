import { describe, expect, it } from 'vitest';

import { isTrialCorrect, summarizeTrials } from './fieldTest';

describe('speech field test scoring', () => {
  it('ignores case, punctuation, and spacing while preserving words', () => {
    expect(isTrialCorrect('start my set', 'START,  MY SET!')).toBe(true);
    expect(isTrialCorrect('start my set', 'start the set')).toBe(false);
  });

  it('counts silent windows and failures separately', () => {
    expect(summarizeTrials([
      { expected: 'no command', transcript: '' },
      { expected: 'no command', transcript: 'start' },
      { expected: 'done', transcript: 'DONE' },
      { expected: 'done', transcript: '', error: 'microphone failed' },
    ])).toEqual({ attempted: 4, completed: 3, correct: 2, falseActivations: 1 });
  });
});
