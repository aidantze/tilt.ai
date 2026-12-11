import { describe, expect, it } from 'vitest';
import { apiUrl } from './client';
import { formatAgo, isStale } from './freshness';

const NOW = new Date('2026-12-11T06:00:00Z');

describe('formatAgo', () => {
  it('formats recent and old times', () => {
    expect(formatAgo('2026-12-11T05:59:40Z', NOW)).toBe('just now');
    expect(formatAgo('2026-12-11T05:53:00Z', NOW)).toBe('7 min ago');
    expect(formatAgo('2026-12-11T03:00:00Z', NOW)).toBe('3 h ago');
    expect(formatAgo('2026-12-08T06:00:00Z', NOW)).toBe('3 days ago');
    expect(formatAgo('not a date', NOW)).toBe('unknown');
  });
  it('never shows negative ages for clock skew', () => {
    expect(formatAgo('2026-12-11T06:05:00Z', NOW)).toBe('just now');
  });
});

describe('isStale', () => {
  it('flags data older than two hours', () => {
    expect(isStale('2026-12-11T04:30:00Z', NOW)).toBe(false);
    expect(isStale('2026-12-11T03:30:00Z', NOW)).toBe(true);
    expect(isStale('garbage', NOW)).toBe(true);
  });
});

describe('apiUrl', () => {
  it('joins paths and adds the version', () => {
    expect(apiUrl('/coins/BTC.json', 'abc', 'https://x.test/api/v1/')).toBe(
      'https://x.test/api/v1/coins/BTC.json?v=abc',
    );
    expect(apiUrl('meta.json', undefined, 'https://x.test/api')).toBe('https://x.test/api/meta.json');
  });
});
