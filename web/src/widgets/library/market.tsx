import { useCallback, useMemo } from 'react';
import { useCoinsIndex, useMarket } from '../../api';
import type { ChartColors } from '../../components/charts/chartTheme';
import { num, pct, sentimentTone, signed, usd, toneClass } from '../../lib/format';
import { seriesTable } from '../../lib/csv';
import { sentimentLabel, tail, toFearGreed } from '../../lib/stats';
import { useWidgetExport } from '../exportContext';
import type { WidgetProps } from '../types';
import { Empty, FillChart, timeAxis, WidgetStatus } from './shared';

export function MarketSentiment({ expanded }: WidgetProps) {
  const { data, isPending, isError } = useMarket();
  const days = expanded ? 365 : 90;
  const s = data?.sentiment.series;
  const view = useMemo(() => s && {
    date: tail(s.date, days), market: tail(s.market, days), all: tail(s.all_coins, days), articles: tail(s.articles, days),
  }, [s, days]);
  useWidgetExport(useMemo(() => view && {
    table: seriesTable({ date: view.date, market_sentiment: view.market, all_coins_sentiment: view.all, articles: view.articles }),
    json: { latest: data?.sentiment.latest, label: data?.sentiment.label, change_24h: data?.sentiment.change_24h, last_14_days: { date: tail(view.date, 14), market: tail(view.market, 14) } },
  }, [view, data]));
  const option = useCallback((c: ChartColors) => ({
    legend: { show: true, top: 0, right: 0 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => num(v, 3) },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: timeAxis(view?.date ?? [], c),
    yAxis: { type: 'value', min: -1, max: 1, splitNumber: 4 },
    series: [
      { name: 'Market news', type: 'line', data: view?.market, showSymbol: false, connectNulls: true, lineStyle: { width: 2 }, areaStyle: { opacity: 0.08 },
        markLine: { silent: true, symbol: 'none', data: [{ yAxis: 0 }], lineStyle: { color: c.line, type: 'dashed' }, label: { show: false } } },
      { name: 'All coins', type: 'line', data: view?.all, showSymbol: false, connectNulls: true, lineStyle: { width: 1.5 } },
    ],
  }), [view]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {data && (
        <div className="h-full flex flex-col">
          <p className="text-sm">
            <span className={`font-bold ${sentimentTone(data.sentiment.label)}`}>{data.sentiment.label}</span>{' '}
            <span className="text-muted">{signed(data.sentiment.latest)} · {signed(data.sentiment.change_24h)} vs yesterday</span>
          </p>
          <div className="flex-1 min-h-0">
            <FillChart option={option} label={`Daily news sentiment for the market and all coins over ${days} days`} />
          </div>
        </div>
      )}
    </WidgetStatus>
  );
}

export function FearGreedGauge({ config }: WidgetProps) {
  const market = useMarket();
  const coins = useCoinsIndex();
  const symbol = config.coin ?? 'MARKET';
  const isMarket = symbol === 'MARKET';
  const coin = coins.data?.coins.find((c) => c.symbol === symbol);
  const score = isMarket ? market.data?.sentiment.latest : coin?.sentiment;
  const index = toFearGreed(score);
  const label = sentimentLabel(score);
  useWidgetExport(useMemo(() => (score === undefined ? null : {
    table: { columns: ['subject', 'sentiment', 'index_0_100', 'label'], rows: [[symbol, score, index, label]] },
    json: { subject: symbol, sentiment: score, index_0_100: index, label },
  }), [symbol, score, index, label]));
  const option = useCallback((c: ChartColors) => ({
    series: [{
      type: 'gauge', min: 0, max: 100, startAngle: 200, endAngle: -20, radius: '95%', center: ['50%', '62%'],
      axisLine: { lineStyle: { width: 14, color: [[0.25, c.negative], [0.475, c.negativeSoft], [0.525, c.neutral], [0.75, c.positiveSoft], [1, c.positive]] } },
      pointer: { width: 4, length: '60%', itemStyle: { color: c.fg } },
      axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
      anchor: { show: true, size: 10, itemStyle: { color: c.fg } },
      detail: { valueAnimation: true, offsetCenter: [0, '35%'], fontSize: 26, fontWeight: 'bold', color: c.fg, formatter: (v: number) => String(v) },
      data: [{ value: index ?? 50 }],
    }],
  }), [index]);
  const loading = isMarket ? market.isPending : coins.isPending;
  return (
    <WidgetStatus loading={loading} error={market.isError || coins.isError}>
      {!isMarket && !coin ? <Empty>No data for {symbol}.</Empty> : (
        <div className="h-full flex flex-col">
          <div className="flex-1 min-h-0">
            <FillChart option={option} label={`Fear and greed gauge for ${isMarket ? 'the market' : symbol}: ${index ?? 'unknown'} of 100, ${label}`} />
          </div>
          <p className={`text-center font-bold ${sentimentTone(label)}`}>{label}</p>
        </div>
      )}
    </WidgetStatus>
  );
}

export function NewsVolume({ expanded }: WidgetProps) {
  const { data, isPending, isError } = useMarket();
  const days = expanded ? 180 : 60;
  const s = data?.sentiment.series;
  const view = useMemo(() => s && { date: tail(s.date, days), articles: tail(s.articles, days) }, [s, days]);
  useWidgetExport(useMemo(() => view && { table: seriesTable(view), json: { last_14_days: { date: tail(view.date, 14), articles: tail(view.articles, 14) } } }, [view]));
  const option = useCallback((c: ChartColors) => ({
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 8, top: 12, bottom: 8, containLabel: true },
    xAxis: { ...timeAxis(view?.date ?? [], c), boundaryGap: true },
    yAxis: { type: 'value', minInterval: 1 },
    series: [{ name: 'Articles', type: 'bar', data: view?.articles, itemStyle: { color: c.accent, borderRadius: [2, 2, 0, 0] } }],
  }), [view]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      <FillChart option={option} label={`Bar chart of news articles per day over ${days} days`} />
    </WidgetStatus>
  );
}

export function Breadth() {
  const { data, isPending, isError } = useMarket();
  const b = data?.breadth;
  const flat = b ? Math.max(0, b.total - b.up_24h - b.down_24h) : 0;
  useWidgetExport(useMemo(() => b && {
    table: { columns: ['up_24h', 'down_24h', 'flat_24h', 'total'], rows: [[b.up_24h, b.down_24h, flat, b.total]] },
    json: { ...b, flat_24h: flat },
  }, [b, flat]));
  const option = useCallback((c: ChartColors) => ({
    tooltip: { trigger: 'item' },
    series: [{
      type: 'pie', radius: ['55%', '85%'], avoidLabelOverlap: true, label: { show: false },
      itemStyle: { borderColor: c.surface, borderWidth: 2 },
      data: [
        { name: 'Up', value: b?.up_24h ?? 0, itemStyle: { color: c.positive } },
        { name: 'Down', value: b?.down_24h ?? 0, itemStyle: { color: c.negative } },
        { name: 'Flat', value: flat, itemStyle: { color: c.line } },
      ],
    }],
  }), [b, flat]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {b && (
        <div className="h-full flex items-center gap-4">
          <div className="flex-1 h-full min-w-0"><FillChart option={option} label={`${b.up_24h} coins up and ${b.down_24h} down of ${b.total}`} /></div>
          <dl className="text-sm space-y-1 shrink-0">
            <div><dt className="inline text-muted">Up </dt><dd className="inline font-bold text-positive">{b.up_24h}</dd></div>
            <div><dt className="inline text-muted">Down </dt><dd className="inline font-bold text-negative">{b.down_24h}</dd></div>
            <div><dt className="inline text-muted">Of </dt><dd className="inline font-bold">{b.total}</dd></div>
          </dl>
        </div>
      )}
    </WidgetStatus>
  );
}

export function TopMovers({ expanded }: WidgetProps) {
  const { data, isPending, isError } = useMarket();
  const n = expanded ? 10 : 5;
  useWidgetExport(useMemo(() => data && {
    table: {
      columns: ['list', 'symbol', 'name', 'close_usd', 'return_1d', 'sentiment'],
      rows: [
        ...data.top_gainers.map((r) => ['gainer', r.symbol, r.name, r.close, r.return_1d, r.sentiment]),
        ...data.top_losers.map((r) => ['loser', r.symbol, r.name, r.close, r.return_1d, r.sentiment]),
      ],
    },
    json: { gainers: data.top_gainers.slice(0, 5), losers: data.top_losers.slice(0, 5) },
  }, [data]));
  const list = (title: string, rows: NonNullable<typeof data>['top_gainers']) => (
    <div className="min-w-0">
      <h4 className="text-xs font-semibold text-muted uppercase tracking-wide">{title}</h4>
      <table className="w-full mt-1 text-sm">
        <thead className="sr-only"><tr><th>Coin</th><th>Price</th><th>24 h</th></tr></thead>
        <tbody>
          {rows.slice(0, n).map((r) => (
            <tr key={r.symbol} className="border-t first:border-t-0">
              <td className="py-1 font-semibold" title={r.name}>{r.symbol}</td>
              <td className="py-1 text-right text-muted tabular-nums">{usd(r.close)}</td>
              <td className={`py-1 text-right font-medium tabular-nums ${toneClass(r.return_1d)}`}>{pct(r.return_1d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {data && (
        <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-4">
          {list('Gainers', data.top_gainers)}
          {list('Losers', data.top_losers)}
        </div>
      )}
    </WidgetStatus>
  );
}

export function SentimentByCoin({ expanded }: WidgetProps) {
  const { data, isPending, isError } = useCoinsIndex();
  const market = useMarket();
  const rows = useMemo(() => (data?.coins ?? [])
    .filter((c) => c.sentiment != null && c.articles_7d > 0)
    .sort((a, b) => b.articles_7d - a.articles_7d)
    .slice(0, expanded ? 30 : 12)
    .sort((a, b) => (a.sentiment ?? 0) - (b.sentiment ?? 0)), [data, expanded]);
  const marketScore = market.data?.sentiment.latest ?? null;
  useWidgetExport(useMemo(() => ({
    table: { columns: ['symbol', 'sentiment', 'label', 'articles_7d'], rows: rows.map((r) => [r.symbol, r.sentiment, r.sentiment_label, r.articles_7d]) },
    json: { market: marketScore, coins: rows.map((r) => ({ symbol: r.symbol, sentiment: r.sentiment, articles_7d: r.articles_7d })) },
  }), [rows, marketScore]));
  const option = useCallback((c: ChartColors) => ({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => num(v, 3) },
    grid: { left: 8, right: 16, top: 22, bottom: 8, containLabel: true },
    xAxis: { type: 'value', min: -1, max: 1 },
    yAxis: { type: 'category', data: rows.map((r) => r.symbol), axisLabel: { color: c.fg } },
    series: [{
      name: 'Sentiment', type: 'bar',
      data: rows.map((r) => ({ value: r.sentiment, itemStyle: { color: (r.sentiment ?? 0) >= 0 ? c.positive : c.negative, borderRadius: 2 } })),
      markLine: marketScore == null ? undefined : {
        silent: true, symbol: 'none', data: [{ xAxis: marketScore }],
        lineStyle: { color: c.accent, type: 'dashed', width: 2 }, label: { formatter: 'Market', color: c.accent },
      },
    }],
  }), [rows, marketScore]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {rows.length ? <FillChart option={option} label="Bar chart of latest news sentiment per coin compared with the market" /> : <Empty>No coin news yet.</Empty>}
    </WidgetStatus>
  );
}
