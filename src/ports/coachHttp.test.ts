import { afterEach, describe, expect, test, vi } from 'vitest';

import { coachRequestHeaders } from './coachHttp';

afterEach(() => vi.unstubAllEnvs());

describe('coach request headers', () => {
  test('adds the controlled-cohort credential when configured', () => {
    vi.stubEnv('EXPO_PUBLIC_SPOTTER_COACH_ACCESS_TOKEN', 'test-token');
    expect(coachRequestHeaders()).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer test-token',
    });
  });

  test('keeps the local development host usable without a credential', () => {
    vi.stubEnv('EXPO_PUBLIC_SPOTTER_COACH_ACCESS_TOKEN', '');
    expect(coachRequestHeaders()).toEqual({ 'Content-Type': 'application/json' });
  });
});
