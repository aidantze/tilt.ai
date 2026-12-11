import { describe, expect, it } from 'vitest';
import { buildResults, type SearchSources } from './search';

const src: SearchSources = {
  coins: [{ symbol: 'BTC', name: 'Bitcoin' }, { symbol: 'ETH', name: 'Ethereum' }, { symbol: 'BCH', name: 'Bitcoin Cash' }],
  strategies: [{ id: 'OLS', label: 'Linear (OLS)' }, { id: 'GBR', label: 'Gradient boosting' }],
  articles: [{ id: 'a1', title: 'Bitcoin ETF inflows rise', source: 'Wire' }, { id: 'a2', title: 'Solana upgrade', source: null }],
};

describe('buildResults', () => {
  it('returns nothing for an empty query', () => {
    expect(buildResults('  ', src)).toEqual([]);
  });
  it('always offers a news search first', () => {
    const r = buildResults('bit', src);
    expect(r[0]).toEqual({ kind: 'news-search', label: 'Search news for “bit”', to: '/news?q=bit' });
  });
  it('ranks an exact symbol above name matches', () => {
    const prices = buildResults('btc', src).filter((r) => r.kind === 'price');
    expect(prices[0].to).toBe('/prices?coin=BTC');
  });
  it('labels coins, strategies and news', () => {
    const kinds = buildResults('bitcoin', src).map((r) => r.kind);
    expect(kinds).toContain('price');
    expect(kinds).toContain('news');
    expect(buildResults('ols', src).find((r) => r.kind === 'strategy')?.to).toBe('/strategies?highlight=OLS');
  });
  it('matches word starts inside names', () => {
    expect(buildResults('cash', src).some((r) => r.to === '/prices?coin=BCH')).toBe(true);
  });
  it('encodes the query in links', () => {
    expect(buildResults('a&b', src)[0].to).toBe('/news?q=a%26b');
  });
});
