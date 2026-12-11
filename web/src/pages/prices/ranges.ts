/** Price-chart time ranges, by calendar date counted back from the latest bar. */
export const RANGE_KEYS = ['7D', '1M', '3M', 'YTD', '1Y'] as const;
export type Range = (typeof RANGE_KEYS)[number];

export const RANGE_WORDS: Record<Range, string> = {
  '7D': 'the last 7 days', '1M': 'the last month', '3M': 'the last 3 months', YTD: 'the year to date', '1Y': 'the last year',
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** First date (YYYY-MM-DD) shown for a range ending at `last`. 7D is the latest bar and the six
 * days before it; 1M/3M/1Y start the day after the same date that many months back; YTD starts
 * on 1 January of the latest bar's year. */
export function rangeStart(last: string, range: Range): string {
  const d = new Date(`${last}T00:00:00Z`);
  if (range === 'YTD') return `${last.slice(0, 4)}-01-01`;
  if (range === '7D') { d.setUTCDate(d.getUTCDate() - 6); return iso(d); }
  const months = range === '1M' ? 1 : range === '3M' ? 3 : 12;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  const daysInMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, daysInMonth) + 1);
  return iso(d);
}

/** Index of the first bar on or after the range start (dates are sorted ascending). */
export function rangeIndex(dates: string[], range: Range): number {
  if (!dates.length) return 0;
  const start = rangeStart(dates[dates.length - 1], range);
  const i = dates.findIndex((d) => d >= start);
  return i < 0 ? dates.length - 1 : i;
}
