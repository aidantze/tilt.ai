/** News page filters (unit tested). Several values of one kind match any of them (OR);
 * different kinds must all match (AND). Kept in the URL so searches can be shared. */
import type { IndexArticle } from '../api';
import { searchArticles } from './news';

export const MOODS = ['Extreme Fear', 'Fear', 'Neutral', 'Greed', 'Extreme Greed'] as const;
export type Mood = (typeof MOODS)[number];

export const RANGES = [
  { key: '24h', label: 'Last 24 hours', ms: 24 * 3600e3 },
  { key: '7d', label: 'Last 7 days', ms: 7 * 24 * 3600e3 },
  { key: '30d', label: 'Last 30 days', ms: 30 * 24 * 3600e3 },
  { key: '90d', label: 'Last 90 days', ms: 90 * 24 * 3600e3 },
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];

export interface NewsFilters {
  terms: string[];      // words searched in titles, summaries, sources and coin tags
  coins: string[];      // coin codes, or MARKET for market-wide stories
  sources: string[];    // provider names; matched case-insensitively as "contains"
  moods: Mood[];
  range: RangeKey | null;
}

export const EMPTY_FILTERS: NewsFilters = { terms: [], coins: [], sources: [], moods: [], range: null };

export const filterCount = (f: NewsFilters) => f.terms.length + f.coins.length + f.sources.length + f.moods.length + (f.range ? 1 : 0);

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];

/** Reads filters from the URL. `topic=` is the older single-coin link and still works. */
export function readFilters(p: URLSearchParams): NewsFilters {
  const topic = p.get('topic');
  const range = p.get('range');
  return {
    terms: uniq(p.getAll('q')),
    coins: uniq([...p.getAll('coin'), ...(topic && topic !== 'ALL' ? [topic] : [])]).map((c) => c.toUpperCase()),
    sources: uniq(p.getAll('source')),
    moods: uniq(p.getAll('mood')).filter((m): m is Mood => (MOODS as readonly string[]).includes(m)),
    range: RANGES.some((r) => r.key === range) ? (range as RangeKey) : null,
  };
}

export function writeFilters(f: NewsFilters): URLSearchParams {
  const p = new URLSearchParams();
  f.terms.forEach((t) => p.append('q', t));
  f.coins.forEach((c) => p.append('coin', c));
  f.sources.forEach((s) => p.append('source', s));
  f.moods.forEach((m) => p.append('mood', m));
  if (f.range) p.set('range', f.range);
  return p;
}

/** Articles matching every filter. With search words, best title matches come first; otherwise newest first. */
export function applyFilters(articles: IndexArticle[], f: NewsFilters, now = Date.now()): IndexArticle[] {
  const span = RANGES.find((r) => r.key === f.range)?.ms;
  const sources = f.sources.map((s) => s.toLowerCase());
  const kept = articles.filter((a) =>
    (!f.coins.length || f.coins.some((c) => (c === 'MARKET' ? a.is_macro || a.symbols.includes('MARKET') : a.symbols.includes(c))))
    && (!sources.length || sources.some((s) => (a.source ?? '').toLowerCase().includes(s)))
    && (!f.moods.length || f.moods.includes(a.sentiment.label))
    && (span == null || now - Date.parse(a.published_at) <= span));
  return searchArticles(kept, f.terms.join(' '));
}

/** Providers whose name contains the text (all providers for empty text), with their story
 * counts, most stories first. */
export function matchSources(articles: IndexArticle[], text: string, limit = 5): { name: string; count: number }[] {
  const q = text.trim().toLowerCase();
  const counts = new Map<string, number>();
  for (const a of articles) {
    const name = a.source?.trim();
    if (name && name.toLowerCase().includes(q)) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}
