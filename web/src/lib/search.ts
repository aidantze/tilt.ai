/** Builds the header search results (unit tested). */
export type ResultKind = 'news-search' | 'price' | 'strategy' | 'news';

export interface SearchResult {
  kind: ResultKind;
  label: string;
  sublabel?: string;
  to: string;
}

export interface SearchSources {
  coins: { symbol: string; name: string }[];
  strategies: { id: string; label: string }[];
  articles: { id: string; title: string; source: string | null }[];
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Lower is better: exact symbol, then prefix, then word prefix, then substring. */
function score(q: string, ...fields: string[]): number {
  let best = Infinity;
  for (const f of fields.map(norm)) {
    if (f === q) best = Math.min(best, 0);
    else if (f.startsWith(q)) best = Math.min(best, 1);
    else if (f.split(/[\s\-_/().]+/).some((w) => w.startsWith(q))) best = Math.min(best, 2);
    else if (q.length >= 3 && f.includes(q)) best = Math.min(best, 3);
  }
  return best;
}

export function buildResults(query: string, src: SearchSources, limits = { price: 5, strategy: 4, news: 5 }): SearchResult[] {
  const raw = query.trim();
  if (!raw) return [];
  const q = norm(raw);
  const out: SearchResult[] = [{ kind: 'news-search', label: `Search news for “${raw}”`, to: `/news?q=${encodeURIComponent(raw)}` }];

  const coins = src.coins
    .map((c) => ({ c, s: score(q, c.symbol, c.name) }))
    .filter((x) => x.s < Infinity)
    .sort((a, b) => a.s - b.s)
    .slice(0, limits.price);
  out.push(...coins.map(({ c }) => ({ kind: 'price' as const, label: `${c.symbol} · ${c.name}`, sublabel: 'Price', to: `/prices?coin=${encodeURIComponent(c.symbol)}` })));

  const strategies = src.strategies
    .map((st) => ({ st, s: score(q, st.id, st.label) }))
    .filter((x) => x.s < Infinity)
    .sort((a, b) => a.s - b.s)
    .slice(0, limits.strategy);
  out.push(...strategies.map(({ st }) => ({ kind: 'strategy' as const, label: st.label, sublabel: 'Strategy', to: `/strategies?highlight=${encodeURIComponent(st.id)}` })));

  if (q.length >= 2) {
    const news = src.articles
      .map((a) => ({ a, s: score(q, a.title) }))
      .filter((x) => x.s < Infinity)
      .sort((x, y) => x.s - y.s)
      .slice(0, limits.news);
    out.push(...news.map(({ a }) => ({ kind: 'news' as const, label: a.title, sublabel: a.source ?? 'News', to: `/news/${encodeURIComponent(a.id)}` })));
  }
  return out;
}
