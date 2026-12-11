/** Small, pure series maths for widgets (unit tested). Inputs may contain nulls. */

/** Daily returns from an equity curve (value_t / value_{t-1} - 1). First entry is null. */
export function returnsFromEquity(equity: (number | null)[]): (number | null)[] {
  return equity.map((v, i) => {
    const prev = equity[i - 1];
    return i === 0 || v == null || prev == null || prev === 0 ? null : v / prev - 1;
  });
}

/** Growth of 1 from daily returns; missing days count as 0%. */
export function cumulative(returns: (number | null)[]): number[] {
  let acc = 1;
  return returns.map((r) => (acc *= 1 + (r ?? 0)));
}

/** Histogram with equal-width bins over [min, max] of the finite values. */
export function histogram(values: (number | null)[], bins = 20, range?: [number, number]): { edges: number[]; counts: number[] } {
  const xs = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!xs.length) return { edges: [], counts: [] };
  const [lo, hi] = range ?? [Math.min(...xs), Math.max(...xs)];
  const width = hi > lo ? (hi - lo) / bins : 1;
  const counts = Array(bins).fill(0);
  for (const x of xs) {
    if (x < lo || x > hi) continue;
    counts[Math.min(bins - 1, Math.floor((x - lo) / width))]++;
  }
  return { edges: Array.from({ length: bins + 1 }, (_, i) => lo + i * width), counts };
}

/** Compounded return per calendar month (YYYY-MM) from dates and daily returns. */
export function monthlyReturns(dates: string[], returns: (number | null)[]): { month: string; ret: number }[] {
  const out = new Map<string, number>();
  dates.forEach((d, i) => {
    const r = returns[i];
    if (r == null) return;
    const m = d.slice(0, 7);
    out.set(m, (1 + (out.get(m) ?? 0)) * (1 + r) - 1);
  });
  return [...out].map(([month, ret]) => ({ month, ret }));
}

/** Last `n` items. */
export function tail<T>(xs: T[], n: number): T[] {
  return n >= xs.length ? xs : xs.slice(xs.length - n);
}

/** Sentiment score (−1..1) to a 0..100 fear and greed index. */
export function toFearGreed(score: number | null | undefined): number | null {
  return score == null ? null : Math.round(Math.max(0, Math.min(100, (score + 1) * 50)));
}

export type SentimentLabel = 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed';

/** Same bands as the pipeline's label_for (pipeline/tilt_pipeline/sentiment.py). */
export function sentimentLabel(score: number | null | undefined): SentimentLabel {
  if (score == null || Number.isNaN(score)) return 'Neutral';
  if (score <= -0.5) return 'Extreme Fear';
  if (score <= -0.05) return 'Fear';
  if (score < 0.05) return 'Neutral';
  if (score <= 0.5) return 'Greed';
  return 'Extreme Greed';
}
