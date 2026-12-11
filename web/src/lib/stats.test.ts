import { describe, expect, it } from 'vitest';
import { cumulative, histogram, monthlyReturns, returnsFromEquity, sentimentLabel, toFearGreed } from './stats';

describe('series maths', () => {
  it('turns an equity curve into daily returns', () => {
    const r = returnsFromEquity([1, 1.1, null, 1.21]);
    expect(r[0]).toBeNull();
    expect(r[1]).toBeCloseTo(0.1);
    expect(r[2]).toBeNull();
    expect(r[3]).toBeNull();
  });
  it('compounds returns, treating gaps as flat', () => {
    const c = cumulative([0.1, null, -0.5]);
    expect(c[0]).toBeCloseTo(1.1);
    expect(c[1]).toBeCloseTo(1.1);
    expect(c[2]).toBeCloseTo(0.55);
  });
  it('bins values including the maximum', () => {
    const h = histogram([0, 0.5, 1, null], 2);
    expect(h.counts).toEqual([1, 2]);
    expect(h.edges).toEqual([0, 0.5, 1]);
    expect(histogram([null], 4)).toEqual({ edges: [], counts: [] });
  });
  it('compounds returns per month', () => {
    const m = monthlyReturns(['2026-01-30', '2026-01-31', '2026-02-01'], [0.1, 0.1, -0.2]);
    expect(m[0].month).toBe('2026-01');
    expect(m[0].ret).toBeCloseTo(0.21);
    expect(m[1].month).toBe('2026-02');
    expect(m[1].ret).toBeCloseTo(-0.2);
  });
});

describe('sentiment helpers', () => {
  it('maps scores to the pipeline bands', () => {
    expect(sentimentLabel(-0.6)).toBe('Extreme Fear');
    expect(sentimentLabel(-0.05)).toBe('Fear');
    expect(sentimentLabel(0)).toBe('Neutral');
    expect(sentimentLabel(0.05)).toBe('Greed');
    expect(sentimentLabel(0.51)).toBe('Extreme Greed');
    expect(sentimentLabel(null)).toBe('Neutral');
  });
  it('maps scores to a 0-100 index', () => {
    expect(toFearGreed(-1)).toBe(0);
    expect(toFearGreed(0.12)).toBe(56);
    expect(toFearGreed(1)).toBe(100);
    expect(toFearGreed(null)).toBeNull();
  });
});
