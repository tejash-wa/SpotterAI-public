#!/usr/bin/env node
// One bounded host smoke request; the coaching key stays in the host process.
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';

import { WorkoutTurnDecisionSchema } from '../src/domain/workoutTurnContract.ts';
import { server } from './workout-turn-server.mjs';

if (!server.listening) await once(server, 'listening');
const port = server.address().port;
const started = performance.now();
try {
  const response = await fetch(`http://127.0.0.1:${port}/workout-turn`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transcript: 'How many sets are left?',
      context: {
        exerciseId: 'seated-pec-fly', phase: 'post_set_checkin', setNumber: 2,
        totalSets: 3, completedSets: 1, selectedReps: 10,
        setElapsedSec: null, restRemainingSec: null,
        predictedSetDurationSec: 70, painReported: false,
      },
    }),
  });
  if (!response.ok) throw new Error(`workout-turn service returned HTTP ${response.status}`);
  const payload = await response.json();
  const decision = WorkoutTurnDecisionSchema.parse(payload.decision);
  if (decision.intent !== 'answer' || decision.answerKind !== 'remaining_sets') {
    throw new Error('Model did not route the set-count request to local status calculation.');
  }
  process.stdout.write(JSON.stringify({
    status: response.status, modelId: payload.modelId, intent: decision.intent,
    answerKind: decision.answerKind, rawCue: decision.response.spokenCue,
    elapsedMs: Math.round(performance.now() - started),
  }) + '\n');
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
