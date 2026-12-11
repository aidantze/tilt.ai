import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fetchJson } from './client';
import { META_POLL_MS } from './config';
import type {
  CoinDetail, CoinsIndex, Market, Meta, NewsLatest, Strategies, Summary,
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
