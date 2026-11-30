import { z } from 'zod';

import { muscleIds } from './exerciseDiscovery.ts';
import type { FeltRegion } from './bodyRegionConcern.ts';

const RegionSchema = z.strictObject({
  muscle: z.enum(muscleIds),
  side: z.enum(['left', 'right', 'center']),
  view: z.enum(['front', 'back']),
});

export const CoachMemoryContextSchema = z.strictObject({
  equipment: z.string().min(1).max(120),
  setupId: z.string().min(1).max(120).nullable(),
});
export type CoachMemoryContext = z.infer<typeof CoachMemoryContextSchema>;

export const FormCheckHistoryOriginSchema = z.enum(['performed_set', 'exploratory', 'synthetic']);
export type FormCheckHistoryOrigin = z.infer<typeof FormCheckHistoryOriginSchema>;

const BaseSchema = z.strictObject({
  concernId: z.string().min(1),
  exerciseId: z.string().min(1),
  sessionId: z.string().min(1).nullable(),
  setNumber: z.number().int().positive().nullable(),
  // Optional so rows written before SPT-26 remain readable. Consumers normalize
  // legacy rows from their set link instead of rewriting local history.
  origin: FormCheckHistoryOriginSchema.optional(),
  atMs: z.number().int().nonnegative(),
});

export const FormCheckHistoryEventSchema = z.discriminatedUnion('kind', [
  BaseSchema.extend({
    kind: z.literal('reported'),
    target: z.enum(muscleIds),
    feltRegions: z.array(RegionSchema).max(12),
  }),
  BaseSchema.extend({
    kind: z.literal('cue_presented'),
    attemptNumber: z.number().int().positive(),
    sourceId: z.string().min(1),
    contentVersion: z.string().min(1).optional(),
    modelId: z.string().min(1).optional(),
    actionId: z.string().min(1).max(80).nullable().optional(),
    spokenCue: z.string().min(1).max(160),
    mentalCue: z.string().min(1).max(120).nullable().optional(),
    context: CoachMemoryContextSchema.nullable().optional(),
  }),
  BaseSchema.extend({
    kind: z.literal('feedback'),
    attemptNumber: z.number().int().nonnegative(),
    outcome: z.enum(['still_off', 'felt_right', 'report_changed', 'dismissed', 'pain']),
  }),
]);

export type FormCheckHistoryEvent = z.infer<typeof FormCheckHistoryEventSchema>;

export type FormCheckAttemptOutcome = 'awaiting_feedback' | 'still_off' | 'felt_right' | 'report_changed' | 'dismissed' | 'pain';

export interface FormCheckAttemptSummary {
  readonly concernId: string;
  readonly exerciseId: string;
  readonly sessionId: string | null;
  readonly setNumber: number | null;
  readonly attemptNumber: number;
  readonly origin: FormCheckHistoryOrigin;
  readonly target: (typeof muscleIds)[number] | null;
  readonly feltRegions: readonly FeltRegion[];
  readonly spokenCue: string;
  readonly mentalCue: string | null;
  readonly context: CoachMemoryContext | null;
  readonly actionId?: string | null;
  readonly sourceId: string;
  readonly contentVersion: string;
  readonly modelId: string | null;
  readonly outcome: FormCheckAttemptOutcome;
  readonly presentedAtMs: number;
}

export function summarizeFormCheckAttempts(events: readonly FormCheckHistoryEvent[]): FormCheckAttemptSummary[] {
  const reports = new Map<string, { target: (typeof muscleIds)[number]; feltRegions: readonly FeltRegion[] }>();
  const attempts = new Map<string, FormCheckAttemptSummary>();
  for (const event of events) {
    if (event.kind === 'reported') {
      reports.set(event.concernId, { target: event.target, feltRegions: event.feltRegions });
    } else if (event.kind === 'cue_presented') {
      const report = reports.get(event.concernId);
      attempts.set(`${event.concernId}:${event.attemptNumber}`, {
        concernId: event.concernId,
        exerciseId: event.exerciseId,
        sessionId: event.sessionId,
        setNumber: event.setNumber,
        attemptNumber: event.attemptNumber,
        origin: event.origin ?? (event.sessionId !== null && event.setNumber !== null ? 'performed_set' : 'exploratory'),
        target: report?.target ?? null,
        feltRegions: report?.feltRegions ?? [],
        spokenCue: event.spokenCue,
        mentalCue: event.mentalCue ?? null,
        context: event.context ?? null,
        actionId: event.actionId ?? null,
        sourceId: event.sourceId,
        contentVersion: event.contentVersion ?? event.sourceId,
        modelId: event.modelId ?? null,
        outcome: 'awaiting_feedback',
        presentedAtMs: event.atMs,
      });
    } else {
      const key = `${event.concernId}:${event.attemptNumber}`;
      const attempt = attempts.get(key);
      // A parked concern may be resumed in another session. Its old cue must not
      // acquire feedback from a different set or an exploratory check.
      if (attempt && attempt.sessionId === event.sessionId && attempt.setNumber === event.setNumber) {
        attempts.set(key, { ...attempt, outcome: event.outcome });
      }
    }
  }
  return [...attempts.values()].sort((a, b) => a.presentedAtMs - b.presentedAtMs);
}
