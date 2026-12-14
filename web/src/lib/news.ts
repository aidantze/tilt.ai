/** News search and "related articles" (unit tested). */
import type { IndexArticle } from '../api';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Articles matching every word of the query in the title, snippet, source or coin tags.
 * Title matches rank first, then newest. An empty query returns everything, newest first. */
export function searchArticles(articles: IndexArticle[], query: string): IndexArticle[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  const byDate = (a: IndexArticle, b: IndexArticle) => b.published_at.localeCompare(a.published_at);
  if (!words.length) return [...articles].sort(byDate);
  const scored: { a: IndexArticle; s: number }[] = [];
  for (const a of articles) {
    const title = norm(a.title);
    const rest = norm(`${a.snippet} ${a.source ?? ''} ${a.symbols.join(' ')}`);
    let s = 0;
    let ok = true;
    for (const w of words) {
      if (title.includes(w)) s += 2;
      else if (rest.includes(w) || a.symbols.some((sym) => norm(sym) === w)) s += 1;
      else { ok = false; break; }
    }
    if (ok) scored.push({ a, s });
  }
  return scored.sort((x, y) => y.s - x.s || byDate(x.a, y.a)).map((x) => x.a);
}

/** Up to `n` other articles sharing the most coin tags (MARKET counts only if nothing else does),
 * newest first among equals. */
export function relatedArticles(article: IndexArticle, all: IndexArticle[], n = 4): IndexArticle[] {
  const coins = new Set(article.symbols.filter((s) => s !== 'MARKET'));
  const tagsOf = (a: IndexArticle) => (coins.size ? a.symbols.filter((s) => coins.has(s)).length : Number(a.symbols.includes('MARKET') || a.is_macro));
  return all
    .filter((a) => a.id !== article.id && a.title !== article.title)
    .map((a) => ({ a, s: tagsOf(a) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || y.a.published_at.localeCompare(x.a.published_at))
    .slice(0, n)
    .map((x) => x.a);
}

/** Articles about any of the given coins, newest first. */
export function articlesAbout(all: IndexArticle[], symbols: Iterable<string>, n = 8): IndexArticle[] {
  const set = new Set(symbols);
  return all.filter((a) => a.symbols.some((s) => set.has(s)))
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, n);
}

/** Close on the day the story came out (or the nearest day before) and the latest close. */
export function moveSince(dates: string[], closes: number[], publishedAt: string): { then: number; now: number; change: number } | null {
  const day = publishedAt.slice(0, 10);
  let i = -1;
  for (let k = 0; k < dates.length && dates[k] <= day; k++) i = k;
  if (i < 0 || !closes.length) return null;
  const then = closes[i];
  const now = closes[closes.length - 1];
  return { then, now, change: now / then - 1 };
}

/** Outlets preferred when the same story comes from several sources, most trusted first. */
export const TRUSTED_SOURCES = [
  'reuters', 'bloomberg', 'financial times', 'wall street journal', 'associated press', 'cnbc', 'fortune', 'forbes',
  'coindesk', 'the block', 'decrypt', 'bitcoin magazine', 'cointelegraph', 'the economic times', 'livemint', 'crypto news',
];

type Dedupable = { title: string; source: string | null; image_url: string | null; published_at: string };

const titleKey = (t: string) => norm(t).replace(/[^a-z0-9]+/g, ' ').trim();
const trustRank = (source: string | null) => {
  const s = (source ?? '').toLowerCase();
  const i = TRUSTED_SOURCES.findIndex((t) => s.includes(t));
  return i < 0 ? TRUSTED_SOURCES.length : i;
};
const DUP_WINDOW_MS = 3 * 24 * 3600 * 1000;

/** One article per story: the same headline (ignoring case and punctuation) within 3 days counts as a
 * duplicate. Keeps the most trusted source, then one with a picture, then the earliest. Order is kept. */
export function dedupeArticles<T extends Dedupable>(articles: T[]): T[] {
  const better = (a: T, b: T) =>
    trustRank(a.source) - trustRank(b.source)
    || Number(!a.image_url) - Number(!b.image_url)
    || a.published_at.localeCompare(b.published_at);
  const groups = new Map<string, T[][]>();
  for (const a of articles) {
    const key = titleKey(a.title);
    const clusters = groups.get(key) ?? [];
    const t = Date.parse(a.published_at);
    const near = clusters.find((c) => c.some((x) => Math.abs(Date.parse(x.published_at) - t) <= DUP_WINDOW_MS));
    if (near) near.push(a); else clusters.push([a]);
    groups.set(key, clusters);
  }
  const keep = new Set<T>();
  for (const clusters of groups.values()) for (const c of clusters) keep.add(c.reduce((best, a) => (better(a, best) < 0 ? a : best)));
  return articles.filter((a) => keep.has(a));
}

/** Whether the nth batch of older stories may load by itself as the reader scrolls. The 10th, 15th,
 * 20th… wait for "Show more", so the reader can reach the footer. */
export const autoLoads = (n: number) => n < 10 || (n - 10) % 5 !== 0;
