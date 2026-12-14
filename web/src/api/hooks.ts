import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { dedupeArticles } from '../lib/news';
import { fetchJson } from './client';
import { META_POLL_MS } from './config';
import type {
  CoinDetail, CoinsIndex, Market, Meta, NewsIndex, NewsLatest, Strategies, Summary,
} from './types.gen';

/** meta.json: polled, always fetched fresh (cache-busted with the current time). */
export function useMeta(): UseQueryResult<Meta> {
  return useQuery({
    queryKey: ['meta'],
    queryFn: ({ signal }) => fetchJson<Meta>('meta.json', String(Date.now()), signal),
    refetchInterval: META_POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

/** Any file listed in meta.json. Keyed by its etag, so it is refetched only when a pipeline
 * run actually changed it, and otherwise served from cache. */
export function useApiFile<T>(path: string | null): UseQueryResult<T> {
  const meta = useMeta();
  const etag = path ? meta.data?.files[path]?.etag : undefined;
  return useQuery({
    queryKey: ['api', path, etag],
    queryFn: ({ signal }) => fetchJson<T>(path as string, etag, signal),
    enabled: Boolean(path && etag),
    staleTime: Infinity,
    placeholderData: (previous) => previous, // keep showing the old version while the new loads
  });
}

export const useMarket = () => useApiFile<Market>('market.json');
export const useCoinsIndex = () => useApiFile<CoinsIndex>('coins/index.json');
export const useCoin = (symbol: string | null) =>
  useApiFile<CoinDetail>(symbol ? `coins/${symbol.toUpperCase()}.json` : null);
export const useNewsLatest = () => useApiFile<NewsLatest>('news/latest.json');
export const useStrategies = () => useApiFile<Strategies>('strategies.json');
export const useSummary = () => useApiFile<Summary>('summary.json');

export type IndexArticle = NewsIndex['articles'][number];

/** A news/latest.json article in the news/index.json shape (it has no per-model scores). */
export function fromLatest(a: NewsLatest['articles'][number]): IndexArticle {
  const { provider: _provider, ...rest } = a;
  return { ...rest, sentiment: { ...a.sentiment, vader: null, hf: null } };
}

/** Every stored article (up to 180 days). Until the pipeline has published news/index.json,
 * falls back to the newest 200 from news/latest.json; `complete` says which one you got. */
/** News archive with duplicate stories removed (`articles`); `all` keeps every article, for opening one by id. */
export function useNewsIndex(): { articles: IndexArticle[] | undefined; all: IndexArticle[] | undefined; complete: boolean; isPending: boolean; isError: boolean } {
  const meta = useMeta();
  const hasIndex = Boolean(meta.data?.files['news/index.json']);
  const index = useApiFile<NewsIndex>(hasIndex ? 'news/index.json' : null);
  const latest = useApiFile<NewsLatest>(meta.data && !hasIndex ? 'news/latest.json' : null);
  const source = hasIndex ? index : latest;
  const all = useMemo(() => {
    if (hasIndex) return index.data?.articles;
    return latest.data?.articles.map(fromLatest);
  }, [hasIndex, index.data, latest.data]);
  const articles = useMemo(() => all && dedupeArticles(all), [all]);
  return {
    articles,
    all,
    complete: hasIndex,
    isPending: meta.isPending || (source.isPending && !articles),
    isError: meta.isError || source.isError,
  };
}
