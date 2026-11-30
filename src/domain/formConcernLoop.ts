import type { FeltRegion } from './bodyRegionConcern.ts';
import type { FormCoachResponse } from './formCoachContract.ts';

export type ConcernStage = 'selecting' | 'checking' | 'trying' | 'resolved' | 'stopped_for_pain';

export interface FormConcernLoop {
  readonly id: string;
  readonly stage: ConcernStage;
  readonly feltRegions: readonly FeltRegion[];
  readonly suggestion: FormCoachResponse | null;
  readonly attempts: number;
  readonly userWords: string;
}

export function newFormConcern(id: string): FormConcernLoop {
  if (!id) throw new Error('form concern ID is required');
  return { id, stage: 'selecting', feltRegions: [], suggestion: null, attempts: 0, userWords: '' };
}

export function withFeltRegions(loop: FormConcernLoop, feltRegions: readonly FeltRegion[]): FormConcernLoop {
  if (loop.stage === 'stopped_for_pain') return loop;
  return { ...loop, stage: 'selecting', feltRegions, suggestion: null };
}

export function withFormConcernWords(loop: FormConcernLoop, userWords: string): FormConcernLoop {
  if (loop.stage === 'stopped_for_pain') return loop;
  return { ...loop, stage: 'selecting', userWords: userWords.slice(0, 300), suggestion: null };
}

export function beginFormCheck(loop: FormConcernLoop): FormConcernLoop {
  if (loop.feltRegions.length === 0 || !['selecting', 'trying'].includes(loop.stage)) return loop;
  return { ...loop, stage: 'checking' };
}

export function receiveFormCue(loop: FormConcernLoop, suggestion: FormCoachResponse): FormConcernLoop {
  if (loop.stage !== 'checking') return loop;
  return { ...loop, stage: 'trying', suggestion, attempts: loop.attempts + 1 };
}

export function retryFormConcern(loop: FormConcernLoop): FormConcernLoop {
  return loop.stage === 'trying' ? { ...loop, stage: 'selecting' } : loop;
}

export function resolveFormConcern(loop: FormConcernLoop): FormConcernLoop {
  return loop.stage === 'trying' && loop.suggestion !== null
    ? { ...loop, stage: 'resolved' }
    : loop;
}

export function stopFormConcernForPain(loop: FormConcernLoop): FormConcernLoop {
  return { ...loop, stage: 'stopped_for_pain' };
}
