export interface ModelCandidate {
  readonly id: string;
  readonly role: 'baseline' | 'challenger';
  readonly observedInputUsdPerMillion: number;
  readonly observedOutputUsdPerMillion: number;
  readonly structuredOutput: 'json_schema' | 'json_only';
  readonly snapshotDate: string;
}

// Prices are research snapshots, never billing constants. Refresh before evaluation.
export const coachingModelCandidates: readonly ModelCandidate[] = [
  {
    id: 'qwen/qwen3-30b-a3b',
    role: 'baseline',
    observedInputUsdPerMillion: 0.12,
    observedOutputUsdPerMillion: 0.5,
    structuredOutput: 'json_schema',
    snapshotDate: '2026-10-14',
  },
  {
    id: 'qwen/qwen3.5-9b',
    role: 'challenger',
    observedInputUsdPerMillion: 0.08,
    observedOutputUsdPerMillion: 0.13,
    structuredOutput: 'json_schema',
    snapshotDate: '2026-10-14',
  },
  {
    id: 'qwen/qwen3.6-35b-a3b',
    role: 'challenger',
    observedInputUsdPerMillion: 0.05,
    observedOutputUsdPerMillion: 0.7,
    structuredOutput: 'json_schema',
    snapshotDate: '2026-10-14',
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    role: 'challenger',
    observedInputUsdPerMillion: 0.15,
    observedOutputUsdPerMillion: 0.6,
    structuredOutput: 'json_schema',
    snapshotDate: '2026-11-20',
  },
  {
    id: 'openai/gpt-4.1-nano',
    role: 'challenger',
    observedInputUsdPerMillion: 0.1,
    observedOutputUsdPerMillion: 0.4,
    structuredOutput: 'json_schema',
    snapshotDate: '2026-10-14',
  },
] as const;

