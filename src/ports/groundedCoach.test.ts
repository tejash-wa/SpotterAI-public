import { afterEach, expect, test, vi } from 'vitest';

import { requestGroundedCoach } from './groundedCoach';

const request = {
  mode: 'starting_cue' as const,
  exercise: { id: 'seated-pec-fly', name: 'Seated pec fly', target: 'chest' as const },
  setContext: { sessionId: 'session-1', setNumber: 1, phase: 'briefing' as const },
  report: { userWords: 'Help me start with the right focus', feltRegions: [] },
  priorOutcomes: [],
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

test('validates the HTTPS decision and retains model and timing provenance', async () => {
  vi.stubEnv('EXPO_PUBLIC_SPOTTER_API_BASE_URL', 'https://coach.example');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    decision: {
      decision: 'silence', actionId: null, actionFamilyId: null, spokenCue: null, mentalCue: null,
      reason: 'No intervention is useful yet.', provenance: null, visualDirective: null,
    },
    modelId: 'test/model', serverRequestMs: 42,
  }), { status: 200 })));
  await expect(requestGroundedCoach(request)).resolves.toMatchObject({
    decision: { decision: 'silence' }, modelId: 'test/model', serverRequestMs: 42,
  });
});

test('reports outages without losing local workout ownership', async () => {
  vi.stubEnv('EXPO_PUBLIC_SPOTTER_API_BASE_URL', 'https://coach.example');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  await expect(requestGroundedCoach(request)).rejects.toThrow('workout and report remain on this phone');
});
