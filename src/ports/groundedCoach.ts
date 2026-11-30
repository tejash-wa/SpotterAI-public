import {
  GroundedCoachDecisionSchema, GroundedCoachRequestSchema,
  type GroundedCoachDecision, type GroundedCoachRequest,
} from '../domain/groundedCoachDecision';
import { coachRequestHeaders } from './coachHttp';

export interface GroundedCoachResult {
  readonly decision: GroundedCoachDecision;
  readonly modelId: string;
  readonly requestMs: number;
  readonly serverRequestMs?: number;
}

export async function requestGroundedCoach(input: GroundedCoachRequest): Promise<GroundedCoachResult> {
  const request = GroundedCoachRequestSchema.parse(input);
  const baseUrl = process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) throw new Error('The live coaching service is not configured. Local workout controls still work.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  const startedAt = performance.now();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/grounded-coach`, {
      method: 'POST', headers: coachRequestHeaders(), body: JSON.stringify(request), signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.name === 'AbortError')) {
      throw new Error('The live coach is unreachable. Your workout and report remain on this phone.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(`The live coach returned ${response.status}. Your workout and report remain on this phone.`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('decision' in payload)) throw new Error('The live coach returned an invalid response.');
  const candidate = payload as { decision: unknown; modelId?: unknown; serverRequestMs?: unknown };
  return {
    decision: GroundedCoachDecisionSchema.parse(candidate.decision),
    modelId: typeof candidate.modelId === 'string' ? candidate.modelId : 'unknown',
    requestMs: performance.now() - startedAt,
    ...(typeof candidate.serverRequestMs === 'number' ? { serverRequestMs: candidate.serverRequestMs } : {}),
  };
}
