// Host-side provider settings shared by the Worker and the local coach server.
// The model and reasoning effort are deploy-time configuration, never app constants.
export const defaultCoachModel = 'deepseek/deepseek-v4.1-flash-1017';

export const coachReasoningEfforts = ['none', 'minimal', 'low', 'medium'] as const;
export type CoachReasoningEffort = typeof coachReasoningEfforts[number];

// Reasoning tokens count toward max_tokens, so a thinking budget needs headroom.
const reasoningHeadroom: Record<CoachReasoningEffort, number> = { none: 0, minimal: 512, low: 1024, medium: 2048 };

export function coachReasoningEffort(value: string | undefined): CoachReasoningEffort {
  const trimmed = value?.trim().toLowerCase();
  return (coachReasoningEfforts as readonly string[]).includes(trimmed ?? '') ? trimmed as CoachReasoningEffort : 'none';
}

export function coachProviderOptions(effort: CoachReasoningEffort, answerTokens: number) {
  return {
    max_tokens: answerTokens + reasoningHeadroom[effort],
    // Route to the fastest provider that honours the structured-output parameters.
    provider: { require_parameters: true, sort: 'latency' },
    reasoning: effort === 'none' ? { enabled: false } : { effort, exclude: true },
  };
}
