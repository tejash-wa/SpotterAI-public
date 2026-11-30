import {
  WorkoutTurnDecisionSchema,
  WorkoutTurnRequestSchema,
  type WorkoutTurnDecision,
  type WorkoutTurnRequest,
} from '../domain/workoutTurnContract';
import { coachRequestHeaders } from './coachHttp';

export interface WorkoutTurnResult {
  readonly decision: WorkoutTurnDecision;
  readonly requestMs: number;
  readonly serverRequestMs?: number;
  readonly modelId: string;
}

export async function requestWorkoutTurn(requestInput: WorkoutTurnRequest): Promise<WorkoutTurnResult> {
  const baseUrl = process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) throw new Error('Live coaching is not configured. Manual workout controls still work.');
  const request = WorkoutTurnRequestSchema.parse(requestInput);
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/workout-turn`, {
      method: 'POST',
      headers: coachRequestHeaders(),
      body: JSON.stringify(request),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(`Coaching service returned ${response.status}. Manual controls still work.`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('decision' in payload)) {
    throw new Error('Coaching service returned an invalid response.');
  }
  const candidate = payload as { decision: unknown; modelId?: unknown; serverRequestMs?: unknown };
  return {
    decision: WorkoutTurnDecisionSchema.parse(candidate.decision),
    requestMs: performance.now() - startedAt,
    modelId: typeof candidate.modelId === 'string' ? candidate.modelId : 'unknown',
    ...(typeof candidate.serverRequestMs === 'number' ? { serverRequestMs: candidate.serverRequestMs } : {}),
  };
}
