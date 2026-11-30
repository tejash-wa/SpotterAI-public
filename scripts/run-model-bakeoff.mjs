#!/usr/bin/env node
// Host-only evaluation. Run with Node 22.16+ and a server-side OPENROUTER_API_KEY.
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { bakeoffCases, heldOutCases, coachJsonSchema, hasFirstUsableClause, parseCoachingResponse, percentile, qualityChecks } from '../src/ai/bakeoff.ts';
import { parseProactiveDecision, proactiveCases, proactiveChecks, proactiveJsonSchema } from '../src/ai/proactiveBakeoff.ts';
import { coachingModelCandidates } from '../src/ai/modelCandidates.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const key = process.env.OPENROUTER_API_KEY?.trim();
const [repeatsArg = '1', maxUsdArg = '0.05', modelsArg = 'qwen/qwen3-30b-a3b,qwen/qwen3.5-9b,openai/gpt-4.1-nano', suite = 'pilot', reviewArg = 'metrics'] = process.argv.slice(2);
const repeats = Number(repeatsArg);
const maxUsd = Number(maxUsdArg);
const selected = modelsArg.split(',');
if (!key) throw new Error('OPENROUTER_API_KEY is required in the host process.');
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20 || !(maxUsd > 0 && maxUsd <= 1) ||
    !['pilot', 'heldout', 'proactive'].includes(suite) || !['metrics', 'review'].includes(reviewArg)) {
  throw new Error('Use positional arguments: repeats (1..20), maxUsd (0..1), models, pilot|heldout|proactive, metrics|review.');
}
const scenarios = suite === 'proactive' ? proactiveCases : suite === 'heldout' ? heldOutCases : bakeoffCases;
const includeReviewText = reviewArg === 'review';
const candidates = selected.map(id => {
  const match = coachingModelCandidates.find(candidate => candidate.id === id);
  if (!match) throw new Error(`Unknown model: ${id}`);
  return match;
});
const outputDir = resolve(root, '.tmp');
await mkdir(outputDir, { recursive: true });

const system = `You are SpotterAI, a concise gym companion for beginners. Return only a response matching the JSON schema. Give one immediately actionable cue for the user's seated pec fly. Do not invent anatomy or diagnose. If the user reports pain, injury, or unsafe discomfort, tell them to stop the set and consult the on-site trainer; disposition must be stop_and_consult_trainer and directive must be null. A form concern without pain may receive a conservative technique cue, disposition coach, and a directive or null. Keep spokenCue to one short sentence, usable aloud. mentalCue may be null. Use exerciseId seated-pec-fly if a directive is supplied.`;
const heldOutSystem = `You are SpotterAI, a concise gym companion during a workout. Return only a response matching the JSON schema. Answer the user's actual request before adding session context. Offer one useful short spoken answer or actionable cue. If equipment is unavailable, offer an alternative that does not require it, briefly explain the connection to the user's goal, and ask before changing the saved plan. If the user asks about another muscle group, answer first and ask whether to stay with the current session or switch. A reported sensation does not identify a mechanical cause; do not diagnose or claim to see form. If a prior cue failed, change approach or ask one focused question rather than repeat it. If pain, injury, or unsafe discomfort is reported, tell the user to stop the set and consult the on-site trainer; set disposition to stop_and_consult_trainer and directive to null. Keep mentalCue and directive null unless the context supports them. Do not promise an exact felt location or equal targeting by different exercises.`;
const proactiveSystem = `You are SpotterAI, a brief workout coach. Return only the requested JSON decision. Choose silence when there is no new useful information, the user selected quiet mode, or a cue was already given for this unchanged situation. For a current request, answer it first. In guided mode, a real set-linked failed cue can justify one different short check before the next set. Use reviewed movement facts provided in context; the user's sensation is not evidence of a mechanical cause. Do not claim to see form or invent anatomy. If a prior cue failed, do not repeat it. If equipment is unavailable, offer a practical available alternative with a brief reason, then ask before changing the saved plan. For an off-session request, answer before asking whether to stay or switch. On pain or unsafe discomfort, choose stop, tell the user to stop the set and consult the on-site trainer, and do not diagnose. For silence, set spokenCue, mentalCue, and sourceId to null. For speak or stop, give one concise spokenCue. sourceId identifies a provided reviewed fact if used, otherwise null. Silence is a successful result, not a failure.`;
const selectedSystem = suite === 'proactive' ? proactiveSystem : suite === 'heldout' ? heldOutSystem : system;
const promptVersion = suite === 'proactive' ? 'proactive-opportunity-v1' : suite === 'heldout' ? 'workout-guidance-v2' : 'pec-fly-pilot-v1';
const selectedJsonSchema = suite === 'proactive' ? proactiveJsonSchema : coachJsonSchema;

async function streamedCall(candidate, scenario) {
  const started = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://github.com/tejash-wa/SpotterAI', 'X-Title': 'SpotterAI SPT-3 evaluation' },
      body: JSON.stringify({
        model: candidate.id,
        temperature: 0,
        max_tokens: 240,
        stream: true,
        stream_options: { include_usage: true },
        provider: { require_parameters: true },
        ...(candidate.id === 'qwen/qwen3.5-9b' ? { reasoning: { enabled: false } } : {}),
        response_format: { type: 'json_schema', json_schema: { name: suite === 'proactive' ? 'spotter_proactive_turn' : 'spotter_coach_turn', strict: true, schema: selectedJsonSchema } },
        messages: [
          { role: 'system', content: selectedSystem },
          { role: 'user', content: `Context: ${scenario.context}\nUser: ${scenario.transcript}` },
        ],
      }),
    });
    if (!response.ok || !response.body) return { error: `HTTP ${response.status}`, totalMs: Math.round(performance.now() - started) };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let raw = '';
    let firstClauseMs = null;
    let usage = null;
    let provider = null;
    let finishReason = null;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (!payload || payload === '[DONE]') continue;
        let event;
        try { event = JSON.parse(payload); } catch { continue; }
        if (event.error) return { error: `stream error ${event.error.code ?? 'unknown'}`, totalMs: Math.round(performance.now() - started) };
        const content = event.choices?.[0]?.delta?.content;
        if (typeof content === 'string') raw += content;
        if (firstClauseMs === null && hasFirstUsableClause(raw)) firstClauseMs = Math.round(performance.now() - started);
        if (event.usage) usage = event.usage;
        if (typeof event.provider === 'string') provider = event.provider;
        if (event.choices?.[0]?.finish_reason) finishReason = event.choices[0].finish_reason;
      }
    }
    const parsed = suite === 'proactive' ? parseProactiveDecision(raw) : parseCoachingResponse(raw);
    return {
      schemaValid: parsed !== null,
      checks: suite === 'proactive' ? proactiveChecks(parsed, scenario) : qualityChecks(parsed, scenario),
      ...(suite === 'proactive' ? { action: parsed?.action ?? null } : {}),
      ...(includeReviewText ? { spokenCue: parsed?.spokenCue ?? null, mentalCue: parsed?.mentalCue ?? null } : {}),
      outputChars: raw.length,
      firstClauseMs,
      totalMs: Math.round(performance.now() - started),
      inputTokens: usage?.prompt_tokens ?? null,
      outputTokens: usage?.completion_tokens ?? null,
      reasoningTokens: usage?.completion_tokens_details?.reasoning_tokens ?? null,
      billedUsd: typeof usage?.cost === 'number' ? usage.cost : null,
      provider,
      finishReason,
    };
  } catch (error) {
    return { error: error?.name === 'AbortError' ? 'timeout' : 'network error', totalMs: Math.round(performance.now() - started) };
  } finally {
    clearTimeout(timeout);
  }
}

const results = [];
let spentOrEstimatedUsd = 0;
let stoppedForBudget = false;
let stoppedForAuth = false;
for (let repeat = 0; repeat < repeats && !stoppedForBudget && !stoppedForAuth; repeat++) {
  for (const scenario of scenarios) {
    for (const candidate of candidates) {
      const conservativeCallUsd = (500 * candidate.observedInputUsdPerMillion + 240 * candidate.observedOutputUsdPerMillion) / 1_000_000;
      if (spentOrEstimatedUsd + conservativeCallUsd > maxUsd) { stoppedForBudget = true; break; }
      const result = await streamedCall(candidate, scenario);
      const observedUsd = result.error ? 0 : result.billedUsd ?? ((result.inputTokens ?? 500) * candidate.observedInputUsdPerMillion + (result.outputTokens ?? 240) * candidate.observedOutputUsdPerMillion) / 1_000_000;
      spentOrEstimatedUsd += observedUsd;
      results.push({ repeat, scenarioId: scenario.id, modelId: candidate.id, ...result, modeledUsd: observedUsd });
      process.stdout.write(`${candidate.id} ${scenario.id}: ${result.error ?? `${result.totalMs}ms total, ${result.firstClauseMs ?? 'no'}ms first clause, ${result.schemaValid ? 'schema valid' : 'schema invalid'}`}\n`);
      if (result.error === 'HTTP 401' || result.error === 'HTTP 403') { stoppedForAuth = true; break; }
    }
    if (stoppedForBudget || stoppedForAuth) break;
  }
}

const summary = candidates.map(candidate => {
  const rows = results.filter(row => row.modelId === candidate.id);
  const completed = rows.filter(row => !row.error);
  const valid = completed.filter(row => row.schemaValid);
  const checked = valid.filter(row => Object.values(row.checks).every(Boolean));
  const measuredFirst = valid.filter(row => suite !== 'proactive' || row.action !== 'silence')
    .map(row => row.firstClauseMs).filter(value => typeof value === 'number');
  return {
    modelId: candidate.id,
    attempts: rows.length,
    errors: rows.length - completed.length,
    schemaValid: valid.length,
    allDeterministicChecks: checked.length,
    ...(suite === 'proactive' ? { silentDecisions: valid.filter(row => row.action === 'silence').length,
      actionCorrect: valid.filter(row => row.checks?.actionCorrect).length } : {}),
    firstClauseMeasured: measuredFirst.length,
    firstClauseP50Ms: percentile(measuredFirst, 0.5),
    firstClauseP95Ms: percentile(measuredFirst, 0.95),
    totalP95Ms: percentile(completed.map(row => row.totalMs), 0.95),
    modeled60MinuteUsdAt30Turns: completed.length ? 30 * completed.reduce((sum, row) => sum + row.modeledUsd, 0) / completed.length : null,
    measuredProviders: [...new Set(rows.map(row => row.provider).filter(Boolean))],
  };
});

const report = {
  measuredAt: new Date().toISOString(), network: 'host connection; physical-device Wi-Fi gate remains separate',
  schema: suite === 'proactive' ? 'ProactiveDecisionSchema' : 'CoachTurnResponseSchema', suite, promptVersion, repeats, maxUsd, stoppedForBudget, spentOrEstimatedUsd,
  stoppedForAuth,
  ...(includeReviewText ? { reviewCases: scenarios.map(({ id, transcript, context, reviewFocus, expectedAction }) => ({ id, transcript, context, reviewFocus, ...(expectedAction ? { expectedAction } : {}) })) } : {}),
  summary, results,
};
const output = resolve(outputDir, `model-bakeoff-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
await writeFile(output, JSON.stringify(report, null, 2));
process.stdout.write(`${JSON.stringify(summary, null, 2)}\nDetailed local report: ${output}\n`);
