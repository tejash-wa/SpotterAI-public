export const fieldTestPrompts = [
  'start my set',
  'done',
  'start rest',
  'skip rest',
  'form feels off',
  'stop for pain',
  'how much time is left',
  'no command',
] as const;

export const fieldTestConditions = ['quiet', 'speaker playback', 'actual gym'] as const;
export type FieldTestCondition = typeof fieldTestConditions[number];

export function normalizeTranscript(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isTrialCorrect(expected: string, transcript: string): boolean {
  return normalizeTranscript(expected === 'no command' ? '' : expected) === normalizeTranscript(transcript);
}

export function summarizeTrials(trials: readonly { expected: string; transcript: string; error?: string | null }[]) {
  const completed = trials.filter((trial) => !trial.error);
  const correct = completed.filter((trial) => isTrialCorrect(trial.expected, trial.transcript)).length;
  const falseActivations = completed.filter((trial) => trial.expected === 'no command' && normalizeTranscript(trial.transcript) !== '').length;
  return { attempted: trials.length, completed: completed.length, correct, falseActivations };
}
