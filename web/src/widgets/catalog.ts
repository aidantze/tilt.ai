import type { WidgetDef } from './types';
import { Breadth, FearGreedGauge, MarketSentiment, NewsVolume, SentimentByCoin, TopMovers } from './library/market';
import { CoinPrice, CoinRisk, CoinSentiment, CoinTable, CumulativeTop5 } from './library/coins';
import {
  CurrentSignals, EquityCurves, MonthlyReturns, ReturnDistribution, RollingSharpe, RollingVol,
  StrategyCorrelation, StrategyMetrics, StrategyRadar,
} from './library/strategies';
import { AiSummary, TopNews } from './library/news';

/** Every widget a user can add. Adding one here makes it available everywhere. */
export const WIDGETS: WidgetDef[] = [
  // Market
  { type: 'market-sentiment', title: 'Market sentiment', category: 'Market', preview: 'multiline',
    description: 'Daily news sentiment for the market and the average across coins.', size: { w: 4, h: 5 }, min: { w: 2, h: 3 }, Component: MarketSentiment },
  { type: 'fear-greed', title: 'Fear and greed', category: 'Market', preview: 'gauge', setting: 'coin-or-market', defaultConfig: { coin: 'MARKET' },
    description: 'A 0–100 gauge of today’s news mood for the market or one coin.', size: { w: 2, h: 4 }, min: { w: 2, h: 3 }, Component: FearGreedGauge },
  { type: 'top-movers', title: 'Top movers (24 h)', category: 'Market', preview: 'table',
    description: 'The biggest gainers and losers over the last 24 hours.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: TopMovers },
  { type: 'breadth', title: 'Market breadth', category: 'Market', preview: 'donut',
    description: 'How many tracked coins are up, down or flat today.', size: { w: 2, h: 3 }, min: { w: 2, h: 2 }, Component: Breadth },
  { type: 'sentiment-by-coin', title: 'Sentiment by coin', category: 'Market', preview: 'hbar',
    description: 'Latest sentiment for the most-covered coins, against the market.', size: { w: 4, h: 6 }, min: { w: 2, h: 4 }, Component: SentimentByCoin },
  { type: 'news-volume', title: 'News volume', category: 'Market', preview: 'bar',
    description: 'How many crypto stories were published each day.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: NewsVolume },

  // Coins
  { type: 'coin-table', title: 'Coin rankings', category: 'Coins', preview: 'table',
    description: 'All tracked coins with price, returns, volatility, sentiment and a 7-day chart. Sortable.', size: { w: 8, h: 7 }, min: { w: 2, h: 4 }, Component: CoinTable },
  { type: 'coin-price', title: 'Price chart', category: 'Coins', preview: 'line', setting: 'coin', defaultConfig: { coin: 'BTC' },
    description: 'Closing price for one coin, from one month to one year.', size: { w: 4, h: 5 }, min: { w: 2, h: 4 }, Component: CoinPrice },
  { type: 'cumulative-top5', title: 'Top 5 coins: cumulative return', category: 'Coins', preview: 'multiline',
    description: 'Growth of $1 in each of the five largest coins.', size: { w: 4, h: 5 }, min: { w: 2, h: 4 }, Component: CumulativeTop5 },
  { type: 'coin-sentiment', title: 'Coin sentiment', category: 'Coins', preview: 'bar', setting: 'coin', defaultConfig: { coin: 'BTC' },
    description: 'Daily news sentiment for one coin.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: CoinSentiment },
  { type: 'coin-risk', title: 'Volatility and drawdown', category: 'Coins', preview: 'multiline', setting: 'coin', defaultConfig: { coin: 'BTC' },
    description: 'Rolling 14-day volatility and the fall from the last peak for one coin.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: CoinRisk },

  // Strategies
  { type: 'equity-curves', title: 'Strategies vs equal weight', category: 'Strategies', preview: 'multiline',
    description: 'Cumulative return of each research model against holding every coin equally.', size: { w: 4, h: 5 }, min: { w: 2, h: 4 }, Component: EquityCurves },
  { type: 'strategy-metrics', title: 'Strategy performance', category: 'Strategies', preview: 'table',
    description: 'Return, Sharpe, drawdown, volatility and hit rate for each strategy.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: StrategyMetrics },
  { type: 'strategy-radar', title: 'Strategy comparison radar', category: 'Strategies', preview: 'radar',
    description: 'Each strategy’s strengths across six metrics at a glance.', size: { w: 3, h: 5 }, min: { w: 2, h: 4 }, Component: StrategyRadar },
  { type: 'rolling-sharpe', title: 'Rolling Sharpe (30 d)', category: 'Strategies', preview: 'multiline',
    description: 'Risk-adjusted return over a moving 30-day window.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: RollingSharpe },
  { type: 'rolling-vol', title: 'Rolling volatility (30 d)', category: 'Strategies', preview: 'multiline',
    description: 'Annualised volatility over a moving 30-day window.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: RollingVol },
  { type: 'monthly-returns', title: 'Monthly returns', category: 'Strategies', preview: 'heatmap',
    description: 'Each strategy’s return per calendar month as a heatmap.', size: { w: 5, h: 4 }, min: { w: 2, h: 3 }, Component: MonthlyReturns },
  { type: 'return-distribution', title: 'Return distribution', category: 'Strategies', preview: 'histogram',
    description: 'How daily returns are spread for each strategy.', size: { w: 4, h: 4 }, min: { w: 2, h: 3 }, Component: ReturnDistribution },
  { type: 'strategy-correlation', title: 'Strategy correlation', category: 'Strategies', preview: 'heatmap',
    description: 'How closely the strategies’ daily returns move together.', size: { w: 3, h: 4 }, min: { w: 2, h: 3 }, Component: StrategyCorrelation },
  { type: 'current-signals', title: 'Current model holdings', category: 'Strategies', preview: 'table',
    description: 'Which coins each model would hold today.', size: { w: 3, h: 6 }, min: { w: 2, h: 3 }, Component: CurrentSignals },

  // News and AI
  { type: 'top-news', title: 'Top news', category: 'News', preview: 'list', setting: 'topic', defaultConfig: { topic: 'ALL' },
    description: 'Latest headlines with sentiment, for all news, the wider market or one coin.', size: { w: 4, h: 6 }, min: { w: 2, h: 3 }, Component: TopNews },
  { type: 'ai-summary', title: 'Daily market summary', category: 'AI', preview: 'text',
    description: 'A short written summary of today’s market and news.', size: { w: 4, h: 5 }, min: { w: 2, h: 3 }, Component: AiSummary },
];

export const WIDGET_BY_TYPE: Record<string, WidgetDef> = Object.fromEntries(WIDGETS.map((w) => [w.type, w]));

/** Title including the instance's setting, e.g. "Price chart · ETH". */
export function widgetTitle(def: WidgetDef, config: { coin?: string; topic?: string }): string {
  const value = def.setting === 'topic' ? config.topic : config.coin;
  if (!value || value === 'ALL') return def.title;
  return `${def.title} · ${value === 'MARKET' ? 'Market' : value}`;
}
