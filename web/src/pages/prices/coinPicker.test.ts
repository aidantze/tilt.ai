import { expect, it } from 'vitest';
import type { CoinsIndex } from '../../api';
import { matchCoins } from './CoinPicker';

const coin = (symbol: string, name: string, rank: number) => ({ symbol, name, rank }) as CoinsIndex['coins'][number];
const C = [coin('ETH', 'Ethereum', 2), coin('BTC', 'Bitcoin', 1), coin('ETC', 'Ethereum Classic', 20), coin('SOL', 'Solana', 5), coin('WBTC', 'Wrapped Bitcoin', 15)];

it('lists by rank for an empty query', () => {
  expect(matchCoins(C, '').map((c) => c.symbol)).toEqual(['BTC', 'ETH', 'SOL', 'WBTC', 'ETC']);
});
it('puts an exact code first, then code prefixes, then names', () => {
  expect(matchCoins(C, 'eth').map((c) => c.symbol)).toEqual(['ETH', 'ETC']);
  expect(matchCoins(C, 'et').map((c) => c.symbol)).toEqual(['ETH', 'ETC']);
  expect(matchCoins(C, 'bitcoin').map((c) => c.symbol)).toEqual(['BTC', 'WBTC']);
  expect(matchCoins(C, 'sola').map((c) => c.symbol)).toEqual(['SOL']);
});
it('returns nothing for no match', () => {
  expect(matchCoins(C, 'doge')).toEqual([]);
});
