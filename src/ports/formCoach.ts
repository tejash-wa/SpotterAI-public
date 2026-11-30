import { FormCoachRequestSchema, FormCoachResponseSchema, type FormCoachRequest, type FormCoachResponse } from '../domain/formCoachContract';
import { eligibleRowActions } from '../domain/rowCoachPolicy';
import { rememberedFormCoach, validateModelFormCoach } from '../domain/formCoachModel';
import { coachRequestHeaders } from './coachHttp';
import { composeSpokenCue, cueChainContentVersion } from '../domain/coachCueChain';

export interface FormCoachResult {
  readonly response: FormCoachResponse;
  readonly modelId: string;
  readonly requestMs: number;
  readonly serverRequestMs?: number;
  readonly fallbackReason?: 'network_unavailable';
}

// A narrow, source-backed prototype. Wider guidance requires human review.
// Source: https://www.acefitness.org/resources/everyone/exercise-library/48/seated-row/
function preparedCue(actionId: 'steady_torso' | 'foot_support', focusId: string, analogy: string, possibleChecks: readonly [string, string]) {
  return {
    sourceId: 'ace-seated-row-draft-v1' as const, actionId, possibleChecks: [...possibleChecks],
    spokenCue: composeSpokenCue(actionId, focusId, analogy), mentalCue: analogy, disposition: 'coach' as const,
    cueChain: { contentVersion: cueChainContentVersion, focusId, analogy, movementReason: 'Prepared offline cue; no model was reached.' },
  };
}

// Offline fallback, written in the same spoken shape as model cues: focus (layer 2), then analogy (layer 3).
const seatedRowChecks = [
  preparedCue('steady_torso', 'tall_chest', 'Like sitting tall in a canoe while your arms paddle.', [
    'Notice whether your torso rocks backward as you pull.',
    'Check whether your lower back arches during the pull.',
  ]),
  preparedCue('foot_support', 'foot_press', 'Like planting your feet in a tug-of-war.', [
    'Check whether your feet stay planted as the handle moves.',
    'Notice whether your knees remain softly bent while your feet stay planted.',
  ]),
];

async function requestLocalFormCoach(input: FormCoachRequest): Promise<FormCoachResult> {
  const request = FormCoachRequestSchema.parse(input);
  if (request.exerciseId !== 'seated-cable-row' ||
      request.feltRegions.length !== 1 ||
      request.feltRegions[0]?.muscle !== 'lower_back') {
    throw new Error('A prepared form check is not available for this combination yet. You can still report the region and consult the on-site trainer.');
  }
  const eligible = eligibleRowActions(request);
  const latestOutcome = new Map(request.priorOutcomes.map(({ actionId, outcome }) => [actionId, outcome]));
  const latestTextOutcome = new Map(request.priorOutcomes.map(({ spokenCue, outcome }) => [spokenCue, outcome]));
  const available = seatedRowChecks.filter((cue) =>
    eligible.includes(cue.actionId) && cue.spokenCue !== request.previousCue && latestTextOutcome.get(cue.spokenCue) !== 'still_off');
  if (!available.length) throw new Error('No different source-backed cue is available for this report. Consult the on-site trainer.');
  const selected = available.find((cue) => latestOutcome.get(cue.actionId) === 'felt_right' || latestTextOutcome.get(cue.spokenCue) === 'felt_right') ?? available[0]!;
  return {
    response: FormCoachResponseSchema.parse(selected),
    modelId: 'local-seated-row-prototype-v1',
    requestMs: 0,
  };
}

export async function requestFormCoach(input: FormCoachRequest): Promise<FormCoachResult> {
  const request = FormCoachRequestSchema.parse(input);
  const remembered = rememberedFormCoach(request);
  if (remembered) return { response: remembered, modelId: 'coach-memory', requestMs: 0 };
  const baseUrl = process.env.EXPO_PUBLIC_SPOTTER_API_BASE_URL?.replace(/\/$/, '');
  if (!baseUrl) return requestLocalFormCoach(request);
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/form-coach`, {
      method: 'POST', headers: coachRequestHeaders(),
      body: JSON.stringify(request), signal: controller.signal,
    });
  } catch (error) {
    if (!(error instanceof TypeError) && !(error instanceof Error && error.name === 'AbortError')) throw error;
    const local = await requestLocalFormCoach(request);
    return { ...local, requestMs: performance.now() - startedAt, fallbackReason: 'network_unavailable' };
  } finally { clearTimeout(timeout); }
  if (!response.ok) throw new Error(`Form coaching service returned ${response.status}. Your report remains saved.`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('response' in payload)) {
    throw new Error('Form coaching service returned an invalid response.');
  }
  const candidate = payload as { response: unknown; modelId?: unknown; serverRequestMs?: unknown };
  return {
    response: validateModelFormCoach(request, candidate.response),
    modelId: typeof candidate.modelId === 'string' ? candidate.modelId : 'unknown',
    requestMs: performance.now() - startedAt,
    ...(typeof candidate.serverRequestMs === 'number' ? { serverRequestMs: candidate.serverRequestMs } : {}),
  };
}
