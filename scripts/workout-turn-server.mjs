#!/usr/bin/env node
// Host-only integration adapter. Keep OPENROUTER_API_KEY out of Expo and the APK.
import { createServer } from 'node:http';

import {
  boundUnreviewedFormAdvice,
  WorkoutTurnDecisionSchema,
  WorkoutTurnRequestSchema,
} from '../src/domain/workoutTurnContract.ts';
import { FormCoachRequestSchema } from '../src/domain/formCoachContract.ts';
import { composeFormCoachResponse, formCoachModelContext, seatedRowReference } from '../src/domain/formCoachModel.ts';
import { cueChainJsonSchema, cueChainSystem } from '../src/domain/coachCueChain.ts';
import { coachProviderOptions, coachReasoningEffort, defaultCoachModel } from '../src/ai/coachProvider.ts';
import { ProactiveCoachRequestSchema, validateProactiveDecision } from '../src/domain/proactiveCoach.ts';

const key = process.env.OPENROUTER_API_KEY;
if (!key) throw new Error('OPENROUTER_API_KEY is required in the host environment.');
const modelId = process.env.SPOTTER_COACH_MODEL || defaultCoachModel;
const reasoning = coachReasoningEffort(process.env.SPOTTER_COACH_REASONING);
const port = Number(process.env.SPOTTER_COACH_PORT || 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid SPOTTER_COACH_PORT.');

const jsonSchema = {
  type: 'object', additionalProperties: false, required: ['intent', 'answerKind', 'response'],
  properties: {
    intent: { type: 'string', enum: ['answer', 'start_set', 'complete_set', 'start_rest', 'resume', 'stop_for_pain'] },
    answerKind: { type: 'string', enum: ['coaching', 'remaining_sets', 'rest_remaining', 'set_elapsed'] },
    response: {
      type: 'object', additionalProperties: false,
      required: ['spokenCue', 'mentalCue', 'disposition', 'directive'],
      properties: {
        spokenCue: { type: 'string', minLength: 1, maxLength: 160 },
        mentalCue: { type: ['string', 'null'] },
        disposition: { type: 'string', enum: ['coach', 'stop_and_consult_trainer'] },
        directive: { type: 'null' },
      },
    },
  },
};

const proactiveJsonSchema = {
  type: 'object', additionalProperties: false,
  required: ['speak', 'sourceId', 'actionId', 'spokenCue', 'reason'],
  properties: {
    speak: { type: 'boolean' },
    sourceId: { type: ['string', 'null'], enum: ['ace-seated-row-draft-v1', null] },
    actionId: { type: ['string', 'null'], enum: ['foot_support', 'steady_torso', 'elbow_path', 'controlled_return', null] },
    spokenCue: { type: ['string', 'null'], maxLength: 160 },
    reason: { type: 'string', enum: ['useful_next_set', 'reinforcement', 'no_new_action', 'uncertain'] },
  },
};
const proactiveSystem = `You are SpotterAI at the boundary before a workout set. A cue interrupts the user's workout, so choose silence unless one concise adjustment from the source facts is likely useful now. The felt-area report is subjective, not a diagnosis. If the last cue failed, do not repeat its action or wording. A helpful prior cue may be reinforced only when its reminder is useful; otherwise stay silent. If speaking, use exactly one eligible action, include a brief reason when helpful, and keep spokenCue under 22 words. Never invent anatomy, promise an effect, or offer pain treatment. If silent, sourceId, actionId, and spokenCue must be null. Return only the JSON schema.`;

const system = `You are SpotterAI in a live workout. The transcript is the user's current request; answer that request before using session context. The current exercise is context.exerciseId; do not assume seated pec fly if another exercise is selected. Return one schema-valid decision. For a question, intent=answer. Set answerKind to remaining_sets for questions about how many sets remain, rest_remaining for remaining rest time, set_elapsed for elapsed set time, and coaching for other questions. The app computes numeric status answers locally, so do not do workout arithmetic in spokenCue. For a form question about seated pec fly, speak a short focus cue followed by one everyday analogy the user can copy, at most 22 words in total (for example: Bring your biceps toward each other, like hugging a big barrel.). Never use anatomy jargon. The seated pec fly brings machine handles together in front of the chest; never describe weights moving toward the upper chest or promise sensation at an exact spot. For other exercises, direct form concerns to the body-map check without inventing technique. If equipment is occupied or unavailable, suggest one or two practical alternatives using other equipment, say briefly how they serve the current goal, then ask whether to switch exercises. Never suggest an option requiring the same unavailable station. If asked about another muscle group, answer briefly first, then ask whether to stay with the current session or switch focus. Asking does not change the saved workout plan. For an explicit workout action, choose the corresponding intent, answerKind=coaching, and give one short acknowledgment. Do not pretend an action happened if the state makes it impossible. For pain, injury, or unsafe discomfort, intent=stop_for_pain, disposition=stop_and_consult_trainer, and tell the user to stop the set and consult the on-site trainer. Do not diagnose. Keep directive and mentalCue null in this first slice.`;

async function readBody(req, schema) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 16_384) throw new Error('request too large');
  }
  return schema.parse(JSON.parse(text));
}

async function respondFormCoach(request) {
  const context = formCoachModelContext(request);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/tejash-wa/SpotterAI', 'X-Title': 'SpotterAI form coach candidate',
      },
      body: JSON.stringify({
        model: modelId, temperature: 0.2, ...coachProviderOptions(reasoning, 260),
        response_format: { type: 'json_schema', json_schema: { name: 'spotter_cue_chain', strict: true, schema: cueChainJsonSchema } },
        messages: [
          { role: 'system', content: cueChainSystem },
          { role: 'user', content: JSON.stringify(context) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`provider HTTP ${response.status}`);
    const payload = await response.json();
    const raw = payload?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string') throw new Error('provider response missing content');
    return composeFormCoachResponse(request, JSON.parse(raw));
  } finally {
    clearTimeout(timer);
  }
}

async function respondProactive(request) {
  const context = {
    ...request,
    sourceId: seatedRowReference.sourceId,
    sourceUrl: seatedRowReference.sourceUrl,
    eligibleActions: request.eligibleActions.map((id) => ({ id, fact: seatedRowReference.actions[id] })),
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/tejash-wa/SpotterAI', 'X-Title': 'SpotterAI proactive coach candidate',
      },
      body: JSON.stringify({
        model: modelId, temperature: 0.2, ...coachProviderOptions(reasoning, 130),
        response_format: { type: 'json_schema', json_schema: { name: 'spotter_proactive_coach', strict: true, schema: proactiveJsonSchema } },
        messages: [
          { role: 'system', content: proactiveSystem },
          { role: 'user', content: JSON.stringify(context) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`provider HTTP ${response.status}`);
    const payload = await response.json();
    const raw = payload?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string') throw new Error('provider response missing content');
    return validateProactiveDecision(request, JSON.parse(raw));
  } finally { clearTimeout(timer); }
}

async function respond(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/tejash-wa/SpotterAI', 'X-Title': 'SpotterAI integrated turn',
      },
      body: JSON.stringify({
        model: modelId, temperature: 0, ...coachProviderOptions(reasoning, 180),
        response_format: { type: 'json_schema', json_schema: { name: 'spotter_workout_turn', strict: true, schema: jsonSchema } },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(request) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`provider HTTP ${response.status}`);
    const payload = await response.json();
    const raw = payload?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string') throw new Error('provider response missing content');
    const decision = WorkoutTurnDecisionSchema.parse(JSON.parse(raw));
    return boundUnreviewedFormAdvice(request, decision);
  } finally {
    clearTimeout(timer);
  }
}

export const server = createServer(async (req, res) => {
  if (req.method !== 'POST' || !['/workout-turn', '/form-coach', '/proactive-coach'].includes(req.url)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const formCoach = req.url === '/form-coach';
    const proactive = req.url === '/proactive-coach';
    const request = await readBody(req, formCoach ? FormCoachRequestSchema : proactive ? ProactiveCoachRequestSchema : WorkoutTurnRequestSchema);
    const decision = formCoach ? await respondFormCoach(request) : proactive ? await respondProactive(request) : await respond(request);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(formCoach ? { response: decision, modelId } : proactive ? { decision, modelId } : { decision, modelId }));
  } catch (error) {
    const status = error instanceof SyntaxError || error?.name === 'ZodError' || error?.message === 'request too large' ? 400 : 502;
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: status === 400 ? 'Invalid request' : 'Coaching request failed' }));
  }
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`SpotterAI workout-turn adapter ready on 127.0.0.1:${port} (${modelId}).\n`);
});
