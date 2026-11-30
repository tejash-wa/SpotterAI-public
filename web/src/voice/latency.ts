/** Nearest-rank percentile; null for an empty sample. */
export function percentile(samples: readonly number[], p: number): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))] ?? null;
}

export interface LatencySummary {
  readonly count: number;
  readonly p50: number | null;
  readonly p90: number | null;
  readonly last: number | null;
}

export function summarize(samples: readonly number[]): LatencySummary {
  return { count: samples.length, p50: percentile(samples, 50), p90: percentile(samples, 90), last: samples.at(-1) ?? null };
}

/** Rolling window so a long session does not grow without bound. */
export class LatencyLog {
  private readonly samples: number[] = [];
  constructor(private readonly limit = 200) {}
  add(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.samples.push(ms);
    if (this.samples.length > this.limit) this.samples.shift();
  }
  summary(): LatencySummary { return summarize(this.samples); }
}
