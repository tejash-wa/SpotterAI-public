import type { CoachTurnResponse } from '@/domain/contracts';

export interface CoachingRequest {
  readonly exerciseId: string;
  readonly coachingMode: string;
  readonly transcript: string;
  readonly recentContext: readonly string[];
}

export interface CoachingMetrics {
  readonly startedAtMs: number;
  readonly firstUsableClauseAtMs: number;
  readonly completedAtMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly modelId: string;
}

export interface CoachingResult {
  readonly response: CoachTurnResponse;
  readonly metrics: CoachingMetrics;
}

export interface CoachingPort {
  respond(request: CoachingRequest): Promise<CoachingResult>;
}

