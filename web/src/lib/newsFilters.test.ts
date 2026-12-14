import { describe, expect, it } from 'vitest';
import type { IndexArticle } from '../api';
import { applyFilters, EMPTY_FILTERS, matchSources, readFilters, writeFilters } from './newsFilters';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const art = (id: string, title: string, source: string, hoursAgo: number, label: IndexArticle['sentiment']['label'], symbols = ['BTC']): IndexArticle => ({
  id, title, snippet: '', url: `https://x/${id}`, source, image_url: null, published_at: new Date(NOW - hoursAgo * 3600e3).toISOString(),
  symbols, is_macro: symbols.includes('MARKET'), sentiment: { compound: 0, pos: 0, neg: 0, neu: 1, vader: null, hf: null, label },
});
const A = [
  art('1', 'Bitcoin ETF inflows', 'Crypto News', 2, 'Greed'),
  art('2', 'Ether slides', 'Crypto News Flash', 30, 'Fear', ['ETH']),
  art('3', 'Bitcoin steady', 'Decrypt', 100, 'Neutral'),
  art('4', 'Markets calm', 'Fortune', 400, 'Neutral', ['MARKET']),
];
const ids = (xs: IndexArticle[]) => xs.map((a) => a.id);

describe('applyFilters', () => {
  it('returns everything newest first with no filters', () => {
    expect(ids(applyFilters(A, EMPTY_FILTERS, NOW))).toEqual(['1', '2', '3', '4']);
  });
  it('matches a source by name, and over a date range', () => {
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, sources: ['crypto news'] }, NOW))).toEqual(['1', '2']);
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, sources: ['Crypto News'], range: '24h' }, NOW))).toEqual(['1']);
  });
  it('combines a coin and a sentiment', () => {
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, coins: ['BTC'], moods: ['Neutral'] }, NOW))).toEqual(['3']);
  });
  it('treats several values of one kind as either', () => {
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, moods: ['Fear', 'Greed'] }, NOW))).toEqual(['1', '2']);
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, coins: ['MARKET', 'ETH'] }, NOW))).toEqual(['2', '4']);
  });
  it('needs every search term', () => {
    expect(ids(applyFilters(A, { ...EMPTY_FILTERS, terms: ['bitcoin', 'steady'] }, NOW))).toEqual(['3']);
  });
});

describe('URL round trip', () => {
  it('keeps every filter, and reads the older topic= link', () => {
    const f = { terms: ['etf'], coins: ['BTC'], sources: ['Decrypt'], moods: ['Neutral' as const], range: '7d' as const };
    expect(readFilters(writeFilters(f))).toEqual(f);
    expect(readFilters(new URLSearchParams('topic=eth&range=bogus&mood=Happy')).coins).toEqual(['ETH']);
    expect(readFilters(new URLSearchParams('range=bogus&mood=Happy'))).toEqual(EMPTY_FILTERS);
  });
});

it('matchSources lists providers containing the text, busiest first', () => {
  expect(matchSources(A, 'crypto news')).toEqual([{ name: 'Crypto News', count: 1 }, { name: 'Crypto News Flash', count: 1 }]);
  expect(matchSources(A, '').length).toBe(4);
});
