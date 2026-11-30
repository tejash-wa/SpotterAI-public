import { describe, expect, test, vi } from 'vitest';

import { handleCoachRequest, type CoachWorkerEnvironment } from './index';

const formRequest = {
  exerciseId: 'seated-cable-row', exerciseName: 'Seated cable row', target: 'lats',
  feltRegions: [{ muscle: 'lower_back', side: 'center', view: 'back' }],
  previousCue: null, previousActionId: null, feedback: 'first_try', priorOutcomes: [],
};
const modelChain = {
  actionId: 'steady_torso', movementReason: 'Lower-back effort can come from rocking the torso during the pull.',
  focusId: 'tall_chest', analogy: 'Like sitting tall in a canoe while your arms paddle.',
  possibleChecks: ['Notice whether your torso rocks backward.'],
};
const formResponse = {
  sourceId: 'ace-seated-row-draft-v1', actionId: 'steady_torso',
  possibleChecks: ['Notice whether your torso rocks backward.'],
  spokenCue: 'Keep your chest tall while only your arms move. Like sitting tall in a canoe while your arms paddle.',
  mentalCue: 'Like sitting tall in a canoe while your arms paddle.', disposition: 'coach',
  cueChain: { contentVersion: 'seated-row-cue-layers-draft-v1', focusId: 'tall_chest',
    analogy: 'Like sitting tall in a canoe while your arms paddle.', movementReason: modelChain.movementReason },
};

function environment(rateLimitSuccess = true): CoachWorkerEnvironment {
  return {
    OPENROUTER_API_KEY: 'provider-secret',
    SPOTTER_COACH_ACCESS_TOKEN: 'cohort-token',
    SPOTTER_COACH_MODEL: 'test/model',
    COACH_RATE_LIMITER: { limit: vi.fn(async () => ({ success: rateLimitSuccess })) },
  };
}

function request(body: unknown, token = 'cohort-token', path = '/form-coach') {
  return new Request(`https://coach.example${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('coaching Worker', () => {
  const groundedRequest = {
    mode: 'form_adjustment',
    exercise: { id: 'seated-pec-fly', name: 'Seated pec fly', target: 'chest' },
    setContext: { sessionId: 'session-1', setNumber: 2, phase: 'active_set' },
    report: {
      userWords: 'I feel this in my left triceps and rear left shoulder',
      feltRegions: [
        { muscle: 'triceps', side: 'left', view: 'back' },
        { muscle: 'shoulders', side: 'left', view: 'back' },
      ],
    },
    priorOutcomes: [],
  };

  test('returns one grounded action with provenance and a server-derived visual directive', async () => {
    const providerFetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      decision: 'cue', actionFamilyId: 'soft_elbows', focusIndex: 0,
      analogy: 'Like carrying two full cups without changing their tilt.', spokenAnswer: null,
      reason: 'Try the reviewed elbow-shape action as one bounded check.',
    }) } }] }), { status: 200 }));
    const response = await handleCoachRequest(
      request(groundedRequest, 'cohort-token', '/grounded-coach'), environment(), providerFetch as typeof fetch,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      decision: {
        decision: 'cue', actionFamilyId: 'soft_elbows',
        provenance: { contentPackId: 'seated-pec-fly-machine-v1', evidenceIds: ['ace-lying-chest-fly'] },
        visualDirective: { jointIds: ['left_elbow', 'right_elbow'], illustrativeOnly: true },
      },
      modelId: 'test/model',
    });
  });

  test('keeps unsupported exercise answers bounded and never invents a visual directive', async () => {
    const providerFetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      decision: 'clarify', actionFamilyId: null, focusIndex: null, analogy: null,
      spokenAnswer: 'Where do you feel the movement, and is there pain?',
      reason: 'No versioned content pack is available for this exercise.',
    }) } }] }), { status: 200 }));
    const response = await handleCoachRequest(request({
      ...groundedRequest,
      exercise: { id: 'barbell-squat', name: 'Barbell squat', target: 'quads' },
    }, 'cohort-token', '/grounded-coach'), environment(), providerFetch as typeof fetch);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      decision: { decision: 'clarify', provenance: null, visualDirective: null },
    });
  });

  test('routes pain without sending it to the provider', async () => {
    const providerFetch = vi.fn();
    const response = await handleCoachRequest(request({
      ...groundedRequest,
      report: { ...groundedRequest.report, userWords: 'I have a sharp painful pinch in my shoulder' },
    }, 'cohort-token', '/grounded-coach'), environment(), providerFetch as typeof fetch);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      decision: { decision: 'stop', spokenCue: 'Stop the set and consult the on-site trainer.' },
    });
    expect(providerFetch).not.toHaveBeenCalled();
  });

  test('authenticates and validates a provider form response', async () => {
    let providerHeaders: HeadersInit | undefined;
    let providerBody: unknown;
    const providerFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      providerHeaders = init?.headers;
      providerBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(modelChain) } }],
      }), { status: 200 });
    });
    const response = await handleCoachRequest(request(formRequest), environment(), providerFetch as typeof fetch);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ response: formResponse, modelId: 'test/model' });
    expect(providerFetch).toHaveBeenCalledOnce();
    expect(providerHeaders).toMatchObject({ Authorization: 'Bearer provider-secret' });
    expect(providerBody).toMatchObject({ model: 'test/model', max_tokens: 260, reasoning: { enabled: false } });
  });

  test('exposes the deploy-time model without requiring a mobile build', async () => {
    const configured = environment();
    configured.SPOTTER_COACH_MODEL = 'anthropic/claude-sonnet-4.5';
    const response = await handleCoachRequest(new Request('https://coach.example/health'), configured);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ready', modelId: 'anthropic/claude-sonnet-4.5', reasoning: 'none' });

    configured.SPOTTER_COACH_MODEL = '   ';
    const fallback = await handleCoachRequest(new Request('https://coach.example/health'), configured);
    expect(await fallback.json()).toEqual({ status: 'ready', modelId: 'deepseek/deepseek-v4.1-flash-1017', reasoning: 'none' });
  });

  test('rejects missing access, oversized input, and rate excess before provider use', async () => {
    const providerFetch = vi.fn();
    expect((await handleCoachRequest(request(formRequest, 'wrong'), environment(), providerFetch as typeof fetch)).status).toBe(401);
    const missingCredential = environment();
    missingCredential.SPOTTER_COACH_ACCESS_TOKEN = '';
    expect((await handleCoachRequest(request(formRequest, 'undefined'), missingCredential, providerFetch as typeof fetch)).status).toBe(401);
    expect((await handleCoachRequest(request(formRequest), environment(false), providerFetch as typeof fetch)).status).toBe(429);
    const oversized = request({ ...formRequest, padding: 'x'.repeat(17_000) });
    expect((await handleCoachRequest(oversized, environment(), providerFetch as typeof fetch)).status).toBe(400);
    expect(providerFetch).not.toHaveBeenCalled();
  });

  test('a reasoning budget adds token headroom and a malformed model answer is an upstream failure', async () => {
    let providerBody: unknown;
    const providerFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      providerBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ...modelChain, focusId: 'elbows_back' }) } }] }), { status: 200 });
    });
    const configured = { ...environment(), SPOTTER_COACH_REASONING: 'low' };
    const response = await handleCoachRequest(request(formRequest), configured, providerFetch as typeof fetch);
    expect(providerBody).toMatchObject({ max_tokens: 1284, reasoning: { effort: 'low', exclude: true } });
    expect(response.status).toBe(502);
  });

  test('does not expose provider errors or credentials', async () => {
    const providerFetch = vi.fn(async () => new Response('upstream details', { status: 500 }));
    const response = await handleCoachRequest(request(formRequest), environment(), providerFetch as typeof fetch);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Coaching request failed' });
  });
});
