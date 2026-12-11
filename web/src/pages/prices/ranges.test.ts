import { expect, it } from 'vitest';
import { rangeIndex, rangeStart } from './ranges';

it('counts ranges back from the latest bar by calendar date', () => {
  expect(rangeStart('2026-12-11', '7D')).toBe('2026-12-05');
  expect(rangeStart('2026-12-11', '1M')).toBe('2026-11-12');
  expect(rangeStart('2026-12-11', '3M')).toBe('2026-09-12');
  expect(rangeStart('2026-12-11', '1Y')).toBe('2025-12-12');
  expect(rangeStart('2026-12-11', 'YTD')).toBe('2026-01-01');
});

it('handles month ends and leap years', () => {
  expect(rangeStart('2026-03-31', '1M')).toBe('2026-03-01'); // 28 Feb + 1 day
  expect(rangeStart('2028-02-29', '1Y')).toBe('2027-03-01');
});

it('rangeIndex finds the first bar in the range, even with gaps', () => {
  const dates = ['2026-12-01', '2026-12-03', '2026-12-06', '2026-12-08', '2026-12-11'];
  expect(rangeIndex(dates, '7D')).toBe(2);
  expect(rangeIndex(dates, 'YTD')).toBe(0);
  expect(rangeIndex([], '7D')).toBe(0);
});
