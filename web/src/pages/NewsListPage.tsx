import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { useNewsIndex } from '../api';
import ArticleCard from '../components/news/ArticleCard';
import DataFreshness from '../components/DataFreshness';
import NewsMoodPanel from '../components/news/NewsMoodPanel';
import { shortDate } from '../lib/format';
import { autoLoads } from '../lib/news';
import { applyFilters, filterCount, matchSources, readFilters, writeFilters, RANGES, type NewsFilters } from '../lib/newsFilters';
import FilterMenu from '../components/news/FilterMenu';
import NewsSearch, { type SearchPick } from '../components/news/NewsSearch';

const PAGE = 24;
/** Short pause so the loading bar is seen before the next batch appears. */
const LOAD_DELAY_MS = 450;

function Skeletons() {
  return (
    <div role="status" aria-label="Loading news" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <div className="skeleton h-80 sm:col-span-2 lg:h-[28rem] rounded-xl" />
      <div className="skeleton h-80 lg:h-[28rem] rounded-xl" />
      {Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-64 rounded-xl" />)}
    </div>
  );
}

/** The filters in use, each removable, plus "Clear all". */
function ActiveFilters({ filters: f, onChange }: { filters: NewsFilters; onChange: (f: NewsFilters) => void }) {
  const items: { key: string; label: string; remove: () => void }[] = [
    ...f.terms.map((t) => ({ key: `q-${t}`, label: `“${t}”`, remove: () => onChange({ ...f, terms: f.terms.filter((x) => x !== t) }) })),
    ...f.sources.map((v) => ({ key: `s-${v}`, label: `Provider: ${v}`, remove: () => onChange({ ...f, sources: f.sources.filter((x) => x !== v) }) })),
    ...f.coins.map((v) => ({ key: `c-${v}`, label: v === 'MARKET' ? 'Market' : v, remove: () => onChange({ ...f, coins: f.coins.filter((x) => x !== v) }) })),
    ...f.moods.map((v) => ({ key: `m-${v}`, label: v, remove: () => onChange({ ...f, moods: f.moods.filter((x) => x !== v) }) })),
    ...(f.range ? [{ key: 'r', label: RANGES.find((r) => r.key === f.range)!.label, remove: () => onChange({ ...f, range: null }) }] : []),
  ];
  if (!items.length) return <span className="text-sm text-muted">Showing all stories</span>;
  return (
    <>
      {items.map((it) => (
        <span key={it.key} className="inline-flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-accent/15 text-sm font-medium">
          {it.label}
          <button type="button" onClick={it.remove} aria-label={`Remove filter ${it.label}`} className="p-0.5 rounded-full hover:bg-accent/25">
            <X size={14} aria-hidden="true" />
          </button>
        </span>
      ))}
      {items.length > 1 && (
        <button type="button" onClick={() => onChange({ terms: [], coins: [], sources: [], moods: [], range: null })} className="text-sm text-accent-fg hover:underline">
          Clear all
        </button>
      )}
    </>
  );
}

export default function NewsListPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const deferred = useDeferredValue(filters);
  const { articles, complete, isPending, isError } = useNewsIndex();
  const [shown, setShown] = useState(PAGE);
  const setFilters = (f: NewsFilters) => setParams(writeFilters(f), { replace: true });

  // Coins and providers with the most stories, for the filter menu and search suggestions.
  const coins = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles ?? []) for (const s of a.symbols) if (s !== 'MARKET') counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  }, [articles]);
  const topSources = useMemo(() => matchSources(articles ?? [], '', 10), [articles]);

  const results = useMemo(() => applyFilters(articles ?? [], deferred), [articles, deferred]);
  const filterKey = params.toString();
  useEffect(() => setShown(PAGE), [filterKey]);

  const addPick = ({ kind, value }: SearchPick) => {
    const add = (list: string[]) => (list.some((x) => x.toLowerCase() === value.toLowerCase()) ? list : [...list, value]);
    if (kind === 'term') setFilters({ ...filters, terms: add(filters.terms) });
    else if (kind === 'source') setFilters({ ...filters, sources: add(filters.sources) });
    else setFilters({ ...filters, coins: add(filters.coins) });
  };

  // Infinite scroll: when the marker under the list comes near the screen, load the next batch.
  // "Show more" stays as a fallback.
  const sentinel = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setNearEnd(e.isIntersecting), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  });

  const oldest = articles?.reduce((m, a) => (a.published_at < m ? a.published_at : m), articles[0]?.published_at ?? '');
  const searching = filterCount(deferred) > 0;
  const [lead, ...rest] = results;
  const side = searching ? [] : rest.slice(0, 3);
  const grid = (searching ? results : rest.slice(2)).slice(0, shown);
  const total = searching ? results.length : Math.max(0, results.length - 3);
  const more = total > shown;
  // Batches loaded so far (by scrolling or the button); counting restarts when the filters change.
  const nextLoad = (shown - PAGE) / PAGE + 1;
  useEffect(() => {
    if (!nearEnd || !more || loadingMore || !autoLoads(nextLoad)) return;
    setLoadingMore(true);
    const t = window.setTimeout(() => { setShown((n) => n + PAGE); setLoadingMore(false); }, LOAD_DELAY_MS);
    return () => { window.clearTimeout(t); setLoadingMore(false); };
  }, [nearEnd, more, shown]);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold">News</h1>
          <p className="mt-1 text-sm text-muted">Crypto headlines with a sentiment score for each story, from −1 (fearful) to +1 (greedy).</p>
          <p className="mt-1 2xl:hidden"><DataFreshness /></p>
        </div>
        <div role="search" className="w-full lg:w-96">
          <NewsSearch articles={articles ?? []} coins={coins} onPick={addPick} />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 mb-4" role="group" aria-label="Filters">
        <FilterMenu filters={filters} coins={coins.slice(0, 12)} sources={topSources} onChange={setFilters} />
        <ActiveFilters filters={filters} onChange={setFilters} />
      </div>

      <p className="text-sm text-muted mb-5" aria-live="polite">
        {articles && (searching
          ? `${results.length} ${results.length === 1 ? 'story matches' : 'stories match'} ${filterCount(deferred) === 1 ? 'this filter' : 'all these filters'}`
          : `${articles.length} stories${oldest ? ` since ${shortDate(oldest)}` : ''}`)}
        {articles && !complete && ' · Showing the newest 200 stories; the full 180-day archive appears after the next data update.'}
      </p>

      {isError && !articles ? (
        <p role="alert" className="rounded-xl border p-8 text-center text-muted">Couldn’t load the news. It will retry automatically.</p>
      ) : isPending || !articles ? <Skeletons /> : results.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed p-12 text-center">
          <p className="font-semibold">No stories match.</p>
          <p className="mt-1 text-sm text-muted">Try fewer words, or a coin code like BTC.</p>
        </div>
      ) : (
        <>
          {!searching && lead && (
            <section aria-label="Top stories" className="mb-8 space-y-5">
              <div className="grid gap-5 lg:grid-cols-3">
                <div className="lg:col-span-2"><ArticleCard article={lead} size="feature" /></div>
                <NewsMoodPanel articles={articles} />
              </div>
              {/* Two featured stories, or three on wide screens (the third joins "More stories" otherwise). */}
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {side.map((a, i) => <div key={a.id} className={i === 2 ? 'hidden xl:block' : ''}><ArticleCard article={a} size="large" /></div>)}
              </div>
            </section>
          )}
          <section aria-label={searching ? 'Search results' : 'More stories'}>
            {!searching && <h2 className="text-lg font-bold mb-4">More stories</h2>}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {grid.map((a, i) => (
                <div key={a.id} className={!searching && i === 0 ? 'xl:hidden' : ''}><ArticleCard article={a} /></div>
              ))}
            </div>
            <div ref={sentinel} aria-hidden="true" />
            {more && (
              <div className="mt-8 flex flex-col items-center gap-4">
                {loadingMore ? (
                  <div role="status" className="w-full max-w-xs text-center">
                    <div className="loading-bar" />
                    <p className="mt-2 text-xs text-muted">Loading older stories…</p>
                  </div>
                ) : (
                  <button type="button" onClick={() => setShown((n) => n + PAGE)} className="px-5 py-2.5 rounded-lg border font-semibold hover:bg-surface-2 hover:border-accent/60">
                    Show more ({total - shown} left)
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
