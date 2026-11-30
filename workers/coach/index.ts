import { FormCoachRequestSchema } from '../../src/domain/formCoachContract';
import { coachProviderOptions, coachReasoningEffort, defaultCoachModel } from '../../src/ai/coachProvider';
import { cueChainJsonSchema, cueChainSystem } from '../../src/domain/coachCueChain';
import { composeFormCoachResponse, formCoachModelContext, seatedRowReference } from '../../src/domain/formCoachModel';
import {
  composeGroundedCoachDecision, groundedCoachContext, groundedCoachJsonSchema, groundedCoachSystem,
  GroundedCoachRequestSchema, isPainGroundedCoachRequest, stopDecision,
} from '../../src/domain/groundedCoachDecision';
import { ProactiveCoachRequestSchema, validateProactiveDecision } from '../../src/domain/proactiveCoach';
import { boundUnreviewedFormAdvice, WorkoutTurnDecisionSchema, WorkoutTurnRequestSchema } from '../../src/domain/workoutTurnContract';

interface RateLimiter { limit(input: { key: string }): Promise<{ success: boolean }>; }
export interface CoachWorkerEnvironment {
  OPENROUTER_API_KEY: string;
  SPOTTER_COACH_ACCESS_TOKEN: string;
  SPOTTER_COACH_MODEL?: string;
  SPOTTER_COACH_REASONING?: string;
  COACH_RATE_LIMITER: RateLimiter;
}

const routes = ['/workout-turn', '/form-coach', '/grounded-coach', '/proactive-coach'] as const;
const maximumBodyBytes = 16_384;
const workoutTurnJsonSchema = {
  type: 'object', additionalProperties: false, required: ['intent', 'answerKind', 'response'],
  properties: {
    intent: { type: 'string', enum: ['answer', 'start_set', 'complete_set', 'start_rest', 'resume', 'stop_for_pain'] },
    answerKind: { type: 'string', enum: ['coaching', 'remaining_sets', 'rest_remaining', 'set_elapsed'] },
    response: { type: 'object', additionalProperties: false, required: ['spokenCue', 'mentalCue', 'disposition', 'directive'], properties: {
      spokenCue: { type: 'string', minLength: 1, maxLength: 160 }, mentalCue: { type: ['string', 'null'] },
      disposition: { type: 'string', enum: ['coach', 'stop_and_consult_trainer'] }, directive: { type: 'null' },
    } },
  },
};
const proactiveJsonSchema = {
  type: 'object', additionalProperties: false, required: ['speak', 'sourceId', 'actionId', 'spokenCue', 'reason'],
  properties: {
    speak: { type: 'boolean' }, sourceId: { type: ['string', 'null'], enum: ['ace-seated-row-draft-v1', null] },
    actionId: { type: ['string', 'null'], enum: ['foot_support', 'steady_torso', 'elbow_path', 'controlled_return', null] },
    spokenCue: { type: ['string', 'null'], maxLength: 160 },
    reason: { type: 'string', enum: ['useful_next_set', 'reinforcement', 'no_new_action', 'uncertain'] },
  },
};

const workoutTurnSystem = `You are SpotterAI in a live workout. The transcript is the user's current request; answer that request before using session context. The current exercise is context.exerciseId; do not assume seated pec fly if another exercise is selected. Return one schema-valid decision. For a question, intent=answer. Set answerKind to remaining_sets for questions about how many sets remain, rest_remaining for remaining rest time, set_elapsed for elapsed set time, and coaching for other questions. The app computes numeric status answers locally, so do not do workout arithmetic in spokenCue. For a form question about seated pec fly, speak a short focus cue followed by one everyday analogy the user can copy, at most 22 words in total (for example: Bring your biceps toward each other, like hugging a big barrel.). Never use anatomy jargon. The seated pec fly brings machine handles together in front of the chest; never describe weights moving toward the upper chest or promise sensation at an exact spot. For other exercises, direct form concerns to the body-map check without inventing technique. If equipment is occupied or unavailable, suggest one or two practical alternatives using other equipment, say briefly how they serve the current goal, then ask whether to switch exercises. Never suggest an option requiring the same unavailable station. If asked about another muscle group, answer briefly first, then ask whether to stay with the current session or switch focus. Asking does not change the saved workout plan. For an explicit workout action, choose the corresponding intent, answerKind=coaching, and give one short acknowledgment. Do not pretend an action happened if the state makes it impossible. For pain, injury, or unsafe discomfort, intent=stop_for_pain, disposition=stop_and_consult_trainer, and tell the user to stop the set and consult the on-site trainer. Do not diagnose. Keep directive and mentalCue null in this first slice.`;
const proactiveSystem = `You are SpotterAI at the boundary before a workout set. A cue interrupts the user's workout, so choose silence unless one concise adjustment from the source facts is likely useful now. The felt-area report is subjective, not a diagnosis. If the last cue failed, do not repeat its action or wording. A helpful prior cue may be reinforced only when its reminder is useful; otherwise stay silent. If speaking, use exactly one eligible action, include a brief reason when helpful, and keep spokenCue under 22 words. Never invent anatomy, promise an effect, or offer pain treatment. If silent, sourceId, actionId, and spokenCue must be null. Return only the JSON schema.`;
type ProviderFetch = typeof fetch;

function coachModel(env: CoachWorkerEnvironment) {
  return env.SPOTTER_COACH_MODEL?.trim() || defaultCoachModel;
}

function json(body: unknown, status: number, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders } });
}
async function readRequestBody(request: Request) {
  if (Number(request.headers.get('content-length') || 0) > maximumBodyBytes) throw new Error('request too large');
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maximumBodyBytes) throw new Error('request too large');
  return JSON.parse(text);
}
async function callProvider(env: CoachWorkerEnvironment, providerFetch: ProviderFetch, system: string, context: unknown, schemaName: string, schema: object, maxTokens: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await providerFetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://github.com/tejash-wa/SpotterAI', 'X-Title': 'SpotterAI controlled coaching test' },
      body: JSON.stringify({
        model: coachModel(env), temperature: 0.2,
        ...coachProviderOptions(coachReasoningEffort(env.SPOTTER_COACH_REASONING), maxTokens),
        response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } },
        messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(context) }],
      }),
    });
    if (!response.ok) throw new Error(`provider HTTP ${response.status}`);
    const payload: unknown = await response.json();
    const raw = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices?.[0]?.message?.content;
    if (typeof raw !== 'string') throw new Error('provider response missing content');
    return JSON.parse(raw) as unknown;
  } finally { clearTimeout(timeout); }
}
class InvalidCoachRequest extends Error {}
function parseRequest<T>(schema: { parse(value: unknown): T }, input: unknown): T {
  try { return schema.parse(input); } catch { throw new InvalidCoachRequest('Invalid request'); }
}
async function dispatch(path: string, input: unknown, env: CoachWorkerEnvironment, providerFetch: ProviderFetch) {
  if (path === '/grounded-coach') {
    const request = parseRequest(GroundedCoachRequestSchema, input);
    if (isPainGroundedCoachRequest(request)) return { decision: stopDecision() };
    const raw = await callProvider(
      env, providerFetch, groundedCoachSystem, groundedCoachContext(request),
      'spotter_grounded_coach', groundedCoachJsonSchema, 260,
    );
    return { decision: composeGroundedCoachDecision(request, raw) };
  }
  if (path === '/form-coach') {
    const request = parseRequest(FormCoachRequestSchema, input);
    const raw = await callProvider(env, providerFetch, cueChainSystem, formCoachModelContext(request), 'spotter_cue_chain', cueChainJsonSchema, 260);
    return { response: composeFormCoachResponse(request, raw) };
  }
  if (path === '/proactive-coach') {
    const request = parseRequest(ProactiveCoachRequestSchema, input);
    const context = { ...request, sourceId: seatedRowReference.sourceId, sourceUrl: seatedRowReference.sourceUrl, eligibleActions: request.eligibleActions.map((id) => ({ id, fact: seatedRowReference.actions[id] })) };
    const raw = await callProvider(env, providerFetch, proactiveSystem, context, 'spotter_proactive_coach', proactiveJsonSchema, 130);
    return { decision: validateProactiveDecision(request, raw) };
  }
  const request = parseRequest(WorkoutTurnRequestSchema, input);
  const raw = await callProvider(env, providerFetch, workoutTurnSystem, request, 'spotter_workout_turn', workoutTurnJsonSchema, 180);
  return { decision: boundUnreviewedFormAdvice(request, WorkoutTurnDecisionSchema.parse(raw)) };
}

export async function handleCoachRequest(request: Request, env: CoachWorkerEnvironment, providerFetch: ProviderFetch = fetch): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && path === '/health') return json({ status: 'ready', modelId: coachModel(env), reasoning: coachReasoningEffort(env.SPOTTER_COACH_REASONING) }, 200);
  if (request.method !== 'POST' || !routes.includes(path as typeof routes[number])) return json({ error: 'Not found' }, 404);
  if (!env.SPOTTER_COACH_ACCESS_TOKEN || request.headers.get('authorization') !== `Bearer ${env.SPOTTER_COACH_ACCESS_TOKEN}`) {
    return json({ error: 'Unauthorized' }, 401);
  }
  if (!(await env.COACH_RATE_LIMITER.limit({ key: 'controlled-cohort' })).success) return json({ error: 'Too many coaching requests' }, 429, { 'Retry-After': '60' });
  const startedAt = performance.now();
  try {
    let body: unknown;
    try { body = await readRequestBody(request); } catch (error) {
      throw error instanceof Error && error.message === 'request too large' ? error : new InvalidCoachRequest('Invalid request');
    }
    const result = await dispatch(path, body, env, providerFetch);
    return json({ ...result, modelId: coachModel(env), serverRequestMs: performance.now() - startedAt }, 200);
  } catch (error) {
    // Only the caller's request can be invalid; a malformed model answer is an upstream failure.
    const invalid = error instanceof InvalidCoachRequest || (error instanceof Error && error.message === 'request too large');
    return json({ error: invalid ? 'Invalid request' : 'Coaching request failed' }, invalid ? 400 : 502);
  }
}

export default { fetch(request: Request, env: CoachWorkerEnvironment) { return handleCoachRequest(request, env); } };
