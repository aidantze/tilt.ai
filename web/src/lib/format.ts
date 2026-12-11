export const pct = (x: number | null | undefined, digits = 1) =>
  x == null || Number.isNaN(x) ? '–' : `${x > 0 ? '+' : ''}${(x * 100).toFixed(digits)}%`;

export const pctPlain = (x: number | null | undefined, digits = 1) =>
  x == null || Number.isNaN(x) ? '–' : `${(x * 100).toFixed(digits)}%`;

export function usd(x: number | null | undefined): string {
  if (x == null) return '–';
  if (x >= 1000) return `$${x.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (x >= 1) return `$${x.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${x.toPrecision(3)}`;
}

export const num = (x: number | null | undefined, digits = 2) =>
  x == null || Number.isNaN(x) ? '–' : x.toFixed(digits);

export const signed = (x: number | null | undefined, digits = 2) =>
  x == null || Number.isNaN(x) ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(digits)}`;

export const toneClass = (x: number | null | undefined) =>
  x == null ? 'text-muted' : x > 0 ? 'text-positive' : x < 0 ? 'text-negative' : 'text-muted';

export function sentimentTone(label: string) {
  if (label.includes('Greed')) return 'text-positive';
  if (label.includes('Fear')) return 'text-negative';
  return 'text-neutral';
}

export const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
