import { afterEach, expect, test, vi } from 'vitest';

import { requestFormCoach } from './formCoach';

const request = {
  exerciseId: 'seated-cable-row', exerciseName: 'Seated cable row', target: 'lats' as const,
  feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
  previousCue: null, feedback: 'first_try' as const, priorOutcomes: [],
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

test('the seated-row prototype offers a different second check without claiming a cause', async () => {
  const first = await requestFormCoach(request);
  const second = await requestFormCoach({ ...request, feedback: 'still_off', previousCue: first.response.spokenCue });
  expect(first.response.possibleChecks).toHaveLength(2);
  expect(first.response.spokenCue).not.toBe(second.response.spokenCue);
  expect(first.response.disposition).toBe('coach');
});

test('configured model adapter validates its response instead of silently using fixed cues', async () => {
  vi.stubEnv('EXPO_PUBLIC_SPOTTER_API_BASE_URL', 'http://127.0.0.1:8787');
  const fetchMock = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({ modelId: 'candidate', response: {
    sourceId: 'ace-seated-row-draft-v1', actionId: 'elbow_path',
    possibleChecks: ['Notice where your elbows move.'],
    spokenCue: 'Draw your elbows back beside your ribs.', mentalCue: 'Picture two rails.', disposition: 'coach',
  } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const result = await requestFormCoach(request);
  expect(result.modelId).toBe('candidate');
  expect(result.response.actionId).toBe('elbow_path');
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8787/form-coach');
});

test('configured model adapter rejects an ungrounded or repeated response', async () => {
  vi.stubEnv('EXPO_PUBLIC_SPOTTER_API_BASE_URL', 'http://127.0.0.1:8787');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ modelId: 'candidate', response: {
    sourceId: 'ace-seated-row-draft-v1', actionId: 'steady_torso',
    possibleChecks: ['Check the torso.'], spokenCue: 'Keep your torso steady.', mentalCue: null, disposition: 'coach',
  } }), { status: 200 })));
  await expect(requestFormCoach({ ...request, feedback: 'still_off', previousCue: 'Keep your torso steady.', previousActionId: 'steady_torso' }))
    .rejects.toThrow('repeated');
  await expect(requestFormCoach({ ...request, feedback: 'still_off', previousCue: 'Keep your torso steady.', previousActionId: 'steady_torso',
    priorOutcomes: [{ spokenCue: 'Sit tall.', actionId: 'steady_torso', outcome: 'still_off' }] }))
    .rejects.toThrow('ineligible');
});

test('a network failure uses a labeled local cue without hiding invalid model output', async () => {
  vi.stubEnv('EXPO_PUBLIC_SPOTTER_API_BASE_URL', 'http://127.0.0.1:8787');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Network request failed'); }));
  const result = await requestFormCoach(request);
  expect(result.modelId).toBe('local-seated-row-prototype-v1');
  expect(result.fallbackReason).toBe('network_unavailable');
  expect(result.response.actionId).toBe('steady_torso');
});

test('unsupported anatomy does not receive generated form advice', async () => {
  await expect(requestFormCoach({ ...request, exerciseId: 'seated-pec-fly' }))
    .rejects.toThrow('not available');
});

test('a prior failed cue is avoided while a prior helpful cue is preferred', async () => {
  const first = (await requestFormCoach(request)).response.spokenCue;
  const second = (await requestFormCoach({ ...request, feedback: 'still_off', previousCue: first })).response.spokenCue;
  expect((await requestFormCoach({
    ...request, priorOutcomes: [{ spokenCue: first, outcome: 'still_off' }],
  })).response.spokenCue).toBe(second);
  expect((await requestFormCoach({
    ...request, priorOutcomes: [{ spokenCue: second, outcome: 'felt_right' }],
  })).response.spokenCue).toBe(second);
  await expect(requestFormCoach({
    ...request, priorOutcomes: [
      { spokenCue: first, outcome: 'still_off' }, { spokenCue: second, outcome: 'still_off' },
    ],
  })).rejects.toThrow('No different source-backed cue');
});
