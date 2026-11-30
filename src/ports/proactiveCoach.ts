import {
  ProactiveCoachRequestSchema, validateProactiveDecision,
  type ProactiveCoachDecision, type ProactiveCoachRequest,
} from '../domain/proactiveCoach';
import { coachRequestHeaders } from './coachHttp';

export interface ProactiveCoachResult {
  readonly decision: ProactiveCoachDecision;
  readonly modelId: string;
  readonly requestMs: number;
  readonly serverRequestMs?: number;
}

export async function requestProactiveCoach(input: ProactiveCoachRequest): Promise<ProactiveCoachResult> {
  const baseUrl = process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) throw new Error('Live coaching is not configured.');
  const request = ProactiveCoachRequestSchema.parse(input);
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/proactive-coach`, {
      method: 'POST', headers: coachRequestHeaders(),
      body: JSON.stringify(request), signal: controller.signal,
    });
  } finally { clearTimeout(timeout); }
  if (!response.ok) throw new Error(`Proactive coach returned ${response.status}.`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('decision' in payload)) {
    throw new Error('Proactive coach returned an invalid response.');
  }
  const candidate = payload as { decision: unknown; modelId?: unknown; serverRequestMs?: unknown };
  return {
    decision: validateProactiveDecision(request, candidate.decision),
    modelId: typeof candidate.modelId === 'string' ? candidate.modelId : 'unknown',
    requestMs: performance.now() - startedAt,
    ...(typeof candidate.serverRequestMs === 'number' ? { serverRequestMs: candidate.serverRequestMs } : {}),
  };
}
