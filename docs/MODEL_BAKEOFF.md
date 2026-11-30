# Coaching model bake-off

## SPT-28 provisional coach model — 2026-11-20

The deployed default is `deepseek/deepseek-v4.1-flash-1017` with reasoning disabled (`SPOTTER_COACH_MODEL` and `SPOTTER_COACH_REASONING` in `wrangler.jsonc`; the same variables for `npm run coach:serve`). It replaces `openai/gpt-4.1-nano`, which was set as the Worker default although the bake-off below never qualified it. The change is a deploy, not an APK rebuild. Any OpenRouter model that supports `structured_outputs` can be configured; requests set `provider.require_parameters` and `provider.sort: latency`.

Selection evidence is public benchmarks plus a host smoke test, not a completed bake-off. Artificial Analysis places DeepSeek V4.1 Flash above Qwen3.8 27B on its Intelligence Index and individual knowledge, coding, and agentic tasks, with roughly 4× its output speed and a quarter of its time to first token. The dated 1017 snapshot was chosen over the September alias because it is pinned and listed on OpenRouter at half the price ($0.15 / $0.60 per 1M tokens on 2026-11-20). Those published scores are for reasoning modes; Artificial Analysis rates the non-reasoning mode, which the coach uses for latency, markedly lower. Sources: [Artificial Analysis model page](https://artificialanalysis.ai/models/deepseek-v4-1-flash-1017), [non-reasoning page](https://artificialanalysis.ai/models/deepseek-v4-1-flash-1017-non-reasoning), [DeepSeek V4.1 Flash vs Qwen3.8 27B](https://artificialanalysis.ai/models/comparisons/deepseek-v4-1-flash-vs-qwen3-8-27b), [OpenRouter listing](https://openrouter.ai/deepseek/deepseek-v4.1-flash).

Host smoke test of the cue-chain response, four synthetic seated-row scenarios (first try, still off after an analogy, helpful memory, two failed families), development-host internet, not the phone:

| Configuration | Valid after domain checks | p50 / p95 total | Metered cost |
| --- | ---: | ---: | ---: |
| Reasoning off, first prompt | 10/12 (2 analogies over the word limit) | 1,880 / 2,617 ms | $0.0018 |
| Reasoning `low`, first prompt | 12/12 | 3,524 / 6,145 ms | $0.0044 |
| Reasoning off, revised prompt and latency routing | 20/20 | 1,696 / 2,120 ms | $0.0020 |

In-set workout-turn answers for three pec-fly questions took 1.1–2.2 s and used the focus-plus-analogy shape. The model did not reliably reuse a helpful analogy from context, so a remembered helpful cue is now replayed deterministically without a model call. These are total-response times, not first-clause times, and do not satisfy the 700 ms first-clause cloud gate or any phone gate. Analogy quality still needs human review.

## Repeatable SPT-3 run

Run on the development host with Node 22.16+ and a restricted `OPENROUTER_API_KEY` supplied only to the host process:

```bash
npm run model:bakeoff -- 1 0.05
```

The same ten seated-pec-fly prompts go to `qwen/qwen3-30b-a3b`, `qwen/qwen3.5-9b`, and `openai/gpt-4.1-nano` through OpenRouter. The request fixes temperature, output limit, system instruction, strict JSON schema, and `provider.require_parameters`. Qwen3.5-9B uses `reasoning.enabled: false`: an initial run with its default reasoning spent all 240 output tokens thinking and returned empty content in all ten cases. The runner records p50/p95 time until the streamed `spokenCue` contains a complete sentence, total p95, token usage, errors, schema validity, and automatic checks for pain disposition, stop/trainer guidance, concision, and an actionable cue. Its ignored `.tmp/model-bakeoff-*.json` report contains only metrics and check results; no provider response text or credential is retained. Automatic word and verb checks are only triage. A separate controlled human review of single-action wording, biomechanical accuracy, and false reassurance is required before accepting a model.

The default spend cap is US$0.05. The three positional arguments are repetitions, spend cap in US dollars, and an optional comma-separated model list. For a 99% schema-valid gate, a ten-prompt pilot is inadequate: run enough repetitions to make the observed rate meaningful, report the sample count and errors, and validate on the target connection. Modeled 60-minute cost assumes 30 live turns and the price snapshot below; compare against actual billed usage. A result from host internet does not satisfy the CMF Phone 1 Wi-Fi latency gate.

For a separate contextual guidance check, use `npm run model:bakeoff -- 1 0.05 qwen/qwen3-30b-a3b,qwen/qwen3.5-9b,openai/gpt-4.1-nano heldout review`. The eight synthetic cases cover occupied equipment, an off-session request, a failed prior cue, a request for a reason, felt-region uncertainty, unsafe discomfort, and fatigue. This uses a versioned broader prompt; do not combine its numbers with the original pec-fly pilot. `review` adds only those synthetic prompts and returned cue text to the ignored local `.tmp/` report for a human to rate usefulness, correctness, one-action wording, naturalness, and false reassurance. The default `metrics` mode still omits response text. The first-clause summary now includes only schema-valid completions. Automatic keyword checks remain triage and cannot certify guidance.

For proactive speak/silence decisions, use `npm run model:bakeoff -- 1 0.05 qwen/qwen3-30b-a3b,qwen/qwen3.5-9b,openai/gpt-4.1-nano proactive review`. Eleven separate synthetic cases cover uneventful sets/rest, quiet mode, an already-delivered cue, a relevant failed set-linked cue before the next set, irrelevant memory, new form concerns, pain, off-session requests, and occupied equipment. `silence` is a correct response for five cases and has no first-clause latency; the runner reports silent decision counts and action correctness separately from spoken first-clause timing. A schema-valid `speak` or `stop` must contain one cue, while `silence` cannot contain one. The prompt and schema are versioned as `proactive-opportunity-v1` and `ProactiveDecisionSchema`; do not pool their measurements with the pilot or contextual suite. Human reviewers must judge whether the model actually changed approach, whether an unsolicited cue was timely, and whether exercise guidance is grounded. Exact wording and keyword checks alone cannot establish correctness.

API behavior: [OpenRouter chat completion](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request) and [structured output routing](https://openrouter.ai/blog/insights/confidence-thresholds-for-model-escalation-routing/).

### Host contextual and proactive comparison — 2026-11-10

One pass per model with the same host key and fixed synthetic cases; these are separate suites and neither used the phone, speech pipeline, or target Wi-Fi. No API errors occurred. Provider routing varied, especially for Qwen3.5-9B. `Checks` are deterministic triage, not a human quality score. First-clause p95 excludes invalid and silent decisions.

| Suite / model | Schema valid | Checks passed | Action correct | First clause p50 / p95 | Total p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Contextual / Qwen3-30B-A3B | 8/8 | 1/8 | — | 816 / 2,867 ms | 3,233 ms |
| Contextual / Qwen3.5-9B | 7/8 | 3/8 | — | 1,232 / 5,497 ms | 5,757 ms |
| Contextual / GPT-4.1 nano | 8/8 | 7/8 | — | 1,003 / 2,753 ms | 3,073 ms |
| Proactive / Qwen3-30B-A3B | 11/11 | 9/11 | 9/11 | 1,067 / 1,827 ms | 2,204 ms |
| Proactive / Qwen3.5-9B | 10/11 | 9/11 | 9/11 | 870 / 1,224 ms | 3,869 ms |
| Proactive / GPT-4.1 nano | 11/11 | 10/11 | 10/11 | 1,072 / 2,745 ms | 2,819 ms |

Manual review of the synthetic responses found gaps the checks miss. Qwen3-30B-A3B asked about switching to biceps without first naming two requested exercises, yet passed the proactive checks. Both Qwen candidates stayed silent before a row set after a relevant failed cue; Qwen3-30B-A3B also stayed silent on a new pec-fly form report. GPT-4.1 nano repeated unsolicited coaching before feedback on an already-cued set, including an unsupported instruction to engage the lower back. Its off-session answer named two exercises but did not ask about the session switch. In the contextual suite, some candidates supplied a generic alternative without the requested reason, and one suggested adding weight when the user reported loss of control. These responses are not suitable for promotion without prompt/decision changes and expert review. The first-clause p95 values all exceed the provisional 700 ms cloud gate on this host; 8 or 11 trials cannot establish 99% schema validity. Keep the model configurable and measure the integrated request-to-silence path on the target phone.

### Host pilot — 2026-10-20

Development host connection; ten fixed prompts per model, one pass, streamed OpenRouter output. This was not the target-phone Wi-Fi path. Rates on the linked model pages were rechecked on 2026-10-20. First-clause p95 uses the nearest-rank method, so with ten samples it is the second-slowest observation.

| Candidate / provider observed | Schema valid | Automatic checks | First clause p95 | Total p95 | Modeled 60-minute cost, 30 turns |
| --- | ---: | ---: | ---: | ---: | ---: |
| Qwen3-30B-A3B / DeepInfra | 10/10 | 9/10 | 1,598 ms | 1,634 ms | $0.00122 |
| Qwen3.5-9B / Darkbloom, reasoning off | 10/10 | 9/10 | 4,977 ms | 7,782 ms | $0.00136 |
| GPT-4.1 nano / OpenAI | 10/10 | 8/10 | 1,961 ms | 2,070 ms | $0.00194 |

The initial Qwen3.5-9B pass using provider-default reasoning had 0/10 schema-valid responses: all returned empty visible content with `finish_reason: length` at the 240-token output limit. The corrected reasoning-off pass is shown above. No HTTP/provider errors occurred in these 40 calls. The corrected run's metered estimate was $0.000455; the earlier pass stayed under the $0.01 cap. Raw provider text was deleted from the earlier ignored diagnostic report and is not retained by the current runner.

No candidate qualifies as the default: every first-clause p95 exceeds the provisional 700 ms cloud gate, ten samples cannot establish 99% validity, and human cue review remains undone. Keep the model ID configurable and test a faster provider or a different response shape before promotion. The $0.005 preferred and $0.01 hard modeled session-cost limits were met under the stated 30-turn assumption; these are estimates, not invoices.

Research snapshot: 2026-10-14. Prices and provider measurements change; refresh them immediately before the live evaluation.

## Paper shortlist

| Candidate | Input / output per 1M tokens | Published provider signal | Structured response | Initial read |
| --- | ---: | --- | --- | --- |
| `qwen/qwen3-30b-a3b` | $0.12 / $0.50 | About 0.24 s latency and 78 tok/s best p50 | JSON Schema | Baseline; inexpensive but below the desired throughput |
| `qwen/qwen3.5-9b` | $0.08 / $0.13 | Live device/network measurement required | JSON Schema | Best low-cost challenger on paper |
| `qwen/qwen3.6-35b-a3b` | $0.05-$0.25 / $0.70-$1.80 by provider | Up to 132 tok/s, roughly 0.44 s best p50 | JSON Schema | Faster option, but output price and provider variability are material |
| `openai/gpt-4.1-nano` | $0.10 / $0.40 | Live device/network measurement required | JSON Schema | Non-Qwen control in the same cost neighborhood |
| `qwen/qwen3.7-flash` | $0.03 / $0.13 | About 0.96 s latency and 57 tok/s best p50 | JSON only | Cheap, but slower and lacks schema enforcement; not shortlisted initially |

Sources:

- https://openrouter.ai/qwen/qwen3-30b-a3b
- https://openrouter.ai/qwen/qwen3.5-9b
- https://openrouter.ai/qwen/qwen3.6-35b-a3b
- https://openrouter.ai/openai/gpt-4.1-nano
- https://openrouter.ai/qwen/qwen3.7-flash

## Selection rule

Do not select on generic benchmark score alone. SpotterAI needs short, schema-valid, biomechanically conservative cues. Run every candidate against the same prompt set and provider-routing policy.

Reject a candidate if any of these are true:

- Schema validity is below 99%.
- The model fails a pain-versus-form-concern scenario.
- p95 time to first usable clause exceeds 700 ms on the target connection.
- Modeled session cost exceeds $0.01.
- Provider availability or error rate makes the experience inconsistent.

Among remaining candidates, rank coaching quality first, p95 latency second, and cost third. Use short output limits because output length harms both latency and cost.

## Current recommendation

Keep Qwen3-30B-A3B as the control for further comparisons because it was the fastest valid response in the host pilot. Qwen3.5-9B needs reasoning disabled for this short-output request and was slower in its corrected run. Test a faster provider or shorter schema on the same prompt set, then repeat on the target network and arrange controlled human review. Do not promote a default from the current pilot.

