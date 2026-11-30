import { expect, test, vi } from 'vitest';

import { captureFormConcernWords, type FormConcernVoicePort } from './formConcernVoice';

test('a form voice capture is provider-independent and exposes each visible phase', async () => {
  const phases: string[] = [];
  const voice: FormConcernVoicePort = {
    prepare: vi.fn(async () => {}),
    listen: vi.fn(async () => ({ transcript: 'left triceps', durationMs: 320, processingMs: 40 })),
    cancel: vi.fn(async () => {}),
  };
  await expect(captureFormConcernWords(voice, (phase) => phases.push(phase))).resolves.toEqual({
    transcript: 'left triceps', durationMs: 320, processingMs: 40,
  });
  expect(phases).toEqual(['preparing', 'listening', 'interpreting']);
});
