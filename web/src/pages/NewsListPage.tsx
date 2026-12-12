import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useNewsIndex } from '../api';
import ArticleCard from '../components/news/ArticleCard';
import DataFreshness from '../components/DataFreshness';
import { shortDate } from '../lib/format';
import { searchArticles } from '../lib/news';
import { filterByTopic } from '../widgets/library/news';

const PAGE = 24;

function Skeletons() {
  return (
    <div role="status" aria-label="Loading news" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <div className="skeleton h-80 sm:col-span-2 lg:row-span-2 lg:h-auto rounded-xl" />
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-64 rounded-xl" />)}
    </div>
  );
}

export default function NewsListPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const topic = params.get('topic') ?? 'ALL';
  const deferredQ = useDeferredValue(q);
  const { articles, complete, isPending, isError } = useNewsIndex();
  const [shown, setShown] = useState(PAGE);

  const setParam = (key: string, value: string, empty: string) => {
    const next = new URLSearchParams(params);
    if (value === empty) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };

  // Coins with the most stories, for the topic chips.
  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles ?? []) for (const s of a.symbols) if (s !== 'MARKET') counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s]) => s);
  }, [articles]);

  const results = useMemo(() => searchArticles(filterByTopic(articles ?? [], topic), deferredQ), [articles, topic, deferredQ]);
  useEffect(() => setShown(PAGE), [deferredQ, topic]);

  const oldest = articles?.reduce((m, a) => (a.published_at < m ? a.published_at : m), articles[0]?.published_at ?? '');
  const searching = deferredQ.trim() !== '' || topic !== 'ALL';
  const [lead, ...rest] = results;
  const side = searching ? [] : rest.slice(0, 2);
  const grid = (searching ? results : rest.slice(2)).slice(0, shown);
  const total = searching ? results.length : Math.max(0, results.length - 3);

  const chip = (value: string, label: string) => (
    <button key={value} type="button" onClick={() => setParam('topic', value, 'ALL')} aria-pressed={topic === value}
      className={`px-3 py-1 rounded-full border text-sm whitespace-nowrap ${topic === value ? 'bg-accent text-on-accent border-transparent font-semibold hover:brightness-110' : 'hover:bg-surface-2 hover:border-accent/60'}`}>
      {label}
    </button>
  );

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold">News</h1>
          <p className="mt-1 text-sm text-muted">Crypto headlines with a sentiment score for each story, from −1 (fearful) to +1 (greedy).</p>
          <p className="mt-1 2xl:hidden"><DataFreshness /></p>
        </div>
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative w-full lg:w-96">
          <label htmlFor="news-search" className="sr-only">Search news</label>
          <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input id="news-search" type="search" value={q} onChange={(e) => setParam('q', e.target.value, '')}
            placeholder="Search headlines, sources or coins" autoComplete="off"
            className="w-full pl-10 pr-10 py-2.5 rounded-lg border bg-surface focus:outline-none focus:ring-2 focus:ring-accent" />
          {q && (
            <button type="button" onClick={() => setParam('q', '', '')} aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-fg">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </form>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 -mx-1 px-1" role="group" aria-label="Filter by topic">
        {chip('ALL', 'All')}
        {chip('MARKET', 'Market')}
        {topics.map((s) => chip(s, s))}
      </div>

      <p className="text-sm text-muted mb-5" aria-live="polite">
        {articles && (searching
          ? `${results.length} ${results.length === 1 ? 'story' : 'stories'}${deferredQ.trim() ? ` matching “${deferredQ.trim()}”` : ''}${topic !== 'ALL' ? ` about ${topic === 'MARKET' ? 'the market' : topic}` : ''}`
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
            <section aria-label="Top stories" className="grid gap-5 lg:grid-cols-3 mb-8">
              <div className="lg:col-span-2"><ArticleCard article={lead} size="feature" /></div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                {side.map((a) => <ArticleCard key={a.id} article={a} size="large" />)}
              </div>
            </section>
          )}
          <section aria-label={searching ? 'Search results' : 'More stories'}>
            {!searching && <h2 className="text-lg font-bold mb-4">More stories</h2>}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {grid.map((a) => <ArticleCard key={a.id} article={a} />)}
            </div>
            {total > shown && (
              <div className="mt-8 text-center">
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="px-5 py-2.5 rounded-lg border font-semibold hover:bg-surface-2">
                  Show more ({total - shown} left)
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
