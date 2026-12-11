import { describe, expect, it } from 'vitest';
import { fromLatest, type IndexArticle } from '../api';
import { articlesAbout, moveSince, relatedArticles, searchArticles } from './news';

const art = (id: string, title: string, symbols: string[], day: number, extra: Partial<IndexArticle> = {}): IndexArticle => ({
  id, title, snippet: '', url: `https://example.com/${id}`, source: 'Example', image_url: null,
  published_at: `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`, symbols, is_macro: false,
  sentiment: { compound: 0, pos: null, neg: null, neu: null, vader: null, hf: null, label: 'Neutral' }, ...extra,
});

const A = [
  art('1', 'Bitcoin ETF inflows surge', ['BTC'], 1),
  art('2', 'Ethereum upgrade ships', ['ETH'], 3, { snippet: 'Also lifts bitcoin miners' }),
  art('3', 'Fed holds rates', ['MARKET'], 2, { is_macro: true }),
  art('4', 'Bitcoin and Ether slide', ['BTC', 'ETH'], 4),
  art('5', 'Solana outage', ['SOL'], 5, { source: 'Café Crypto' }),
];

describe('searchArticles', () => {
  it('returns everything newest first for an empty query', () => {
    expect(searchArticles(A, '  ').map((a) => a.id)).toEqual(['5', '4', '2', '3', '1']);
  });
  it('ranks title matches above snippet matches, then by date', () => {
    expect(searchArticles(A, 'bitcoin').map((a) => a.id)).toEqual(['4', '1', '2']);
  });
  it('needs every word and ignores case and accents', () => {
    expect(searchArticles(A, 'BITCOIN etf').map((a) => a.id)).toEqual(['1']);
    expect(searchArticles(A, 'cafe').map((a) => a.id)).toEqual(['5']);
  });
  it('matches coin tags', () => {
    expect(searchArticles(A, 'sol').map((a) => a.id)).toEqual(['5']);
  });
});

describe('relatedArticles', () => {
  it('prefers articles sharing more coins and skips the article itself', () => {
    expect(relatedArticles(A[3], A).map((a) => a.id)).toEqual(['2', '1']);
  });
  it('falls back to market stories for a market article', () => {
    expect(relatedArticles(art('9', 'Macro view', ['MARKET'], 6), A).map((a) => a.id)).toEqual(['3']);
  });
});

it('articlesAbout filters by coin, newest first', () => {
  expect(articlesAbout(A, ['ETH', 'SOL']).map((a) => a.id)).toEqual(['5', '4', '2']);
});

it('fromLatest drops the provider and adds empty per-model scores', () => {
  const latest = { ...A[0], provider: 'gnews' as const, sentiment: { compound: 0.2, pos: 0.3, neg: 0.1, neu: 0.6, label: 'Neutral' as const } };
  const out = fromLatest(latest);
  expect('provider' in out).toBe(false);
  expect(out.sentiment).toEqual({ compound: 0.2, pos: 0.3, neg: 0.1, neu: 0.6, vader: null, hf: null, label: 'Neutral' });
});

describe('moveSince', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-04'];
  const closes = [100, 110, 121];
  it('uses the close on the publish day', () => {
    expect(moveSince(dates, closes, '2026-12-02T15:00:00Z')).toEqual({ then: 110, now: 121, change: expect.closeTo(0.1, 10) });
  });
  it('uses the day before when the publish day is missing', () => {
    expect(moveSince(dates, closes, '2026-12-03T01:00:00Z')?.then).toBe(110);
  });
  it('returns null for a story older than the price history', () => {
    expect(moveSince(dates, closes, '2026-11-30T00:00:00Z')).toBeNull();
  });
});
