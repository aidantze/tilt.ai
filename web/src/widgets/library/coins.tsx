import { useCallback, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useCoin, useCoinsIndex } from '../../api';
import type { CoinsIndex } from '../../api';
import type { ChartColors } from '../../components/charts/chartTheme';
import { num, pct, pctPlain, sentimentTone, toneClass, usd } from '../../lib/format';
import { seriesTable } from '../../lib/csv';
import { cumulative, tail } from '../../lib/stats';
import { useWidgetExport } from '../exportContext';
import type { WidgetProps } from '../types';
import { Empty, FillChart, Sparkline, timeAxis, WidgetStatus } from './shared';

type Coin = CoinsIndex['coins'][number];
type SortKey = 'rank' | 'close' | 'return_1d' | 'return_7d' | 'volatility_14' | 'sentiment';

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'rank', label: '#' },
  { key: 'close', label: 'Price', className: 'text-right' },
  { key: 'return_1d', label: '24 h', className: 'text-right' },
  { key: 'return_7d', label: '7 d', className: 'text-right' },
  { key: 'volatility_14', label: 'Vol (14 d)', className: 'text-right hidden @[560px]:table-cell' },
  { key: 'sentiment', label: 'Sentiment', className: 'text-right hidden @[460px]:table-cell' },
];

export function CoinTable({ expanded }: WidgetProps) {
  const { data, isPending, isError } = useCoinsIndex();
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'rank', desc: false });
  const rows = useMemo(() => {
    const list = [...(data?.coins ?? [])];
    const v = (c: Coin) => c[sort.key] ?? (sort.desc ? -Infinity : Infinity);
    list.sort((a, b) => (sort.desc ? v(b) - v(a) : v(a) - v(b)));
    return expanded ? list : list.slice(0, 25);
  }, [data, sort, expanded]);
  useWidgetExport(useMemo(() => data && {
    table: {
      columns: ['rank', 'symbol', 'name', 'close_usd', 'return_1d', 'return_7d', 'volatility_14', 'sentiment', 'sentiment_label', 'articles_7d'],
      rows: data.coins.map((c) => [c.rank, c.symbol, c.name, c.close, c.return_1d, c.return_7d, c.volatility_14, c.sentiment, c.sentiment_label, c.articles_7d]),
    },
    json: data.coins.slice(0, 20).map((c) => ({ symbol: c.symbol, close: c.close, return_1d: c.return_1d, return_7d: c.return_7d, sentiment: c.sentiment })),
  }, [data]));
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'rank' }));
  return (
    <WidgetStatus loading={isPending} error={isError}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface z-[1]">
          <tr className="text-xs text-muted">
            {COLUMNS.slice(0, 1).map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={toggle} />)}
            <th scope="col" className="py-1.5 text-left font-medium">Coin</th>
            {COLUMNS.slice(1).map((c) => <SortHeader key={c.key} col={c} sort={sort} onSort={toggle} />)}
            <th scope="col" className="py-1.5 text-right font-medium hidden @[380px]:table-cell">7 d chart</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.symbol} className="border-t">
              <td className="py-1.5 text-muted tabular-nums">{c.rank ?? '–'}</td>
              <td className="py-1.5">
                <span className="inline-flex items-center gap-2 min-w-0">
                  {c.image_url && <img src={c.image_url} alt="" width={18} height={18} loading="lazy" className="rounded-full shrink-0" />}
                  <span className="font-semibold">{c.symbol}</span>
                  <span className="text-muted truncate hidden @[520px]:inline">{c.name}</span>
                </span>
              </td>
              <td className="py-1.5 text-right tabular-nums">{usd(c.close)}</td>
              <td className={`py-1.5 text-right tabular-nums ${toneClass(c.return_1d)}`}>{pct(c.return_1d)}</td>
              <td className={`py-1.5 text-right tabular-nums ${toneClass(c.return_7d)}`}>{pct(c.return_7d)}</td>
              <td className="py-1.5 text-right tabular-nums hidden @[560px]:table-cell">{pctPlain(c.volatility_14)}</td>
              <td className={`py-1.5 text-right hidden @[460px]:table-cell ${sentimentTone(c.sentiment_label)}`}>{num(c.sentiment)}</td>
              <td className="py-1.5 text-right hidden @[380px]:table-cell"><span className="inline-block align-middle"><Sparkline values={c.sparkline_7d} /></span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </WidgetStatus>
  );
}

function SortHeader({ col, sort, onSort }: { col: (typeof COLUMNS)[number]; sort: { key: SortKey; desc: boolean }; onSort: (k: SortKey) => void }) {
  const active = sort.key === col.key;
  return (
    <th scope="col" aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'} className={`py-1.5 font-medium ${col.className ?? 'text-left'}`}>
      <button type="button" onClick={() => onSort(col.key)} className={`inline-flex items-center gap-0.5 hover:text-fg ${active ? 'text-fg' : ''}`}>
        {col.label}
        {active && (sort.desc ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
      </button>
    </th>
  );
}

const RANGE_DAYS = { '1M': 30, '3M': 90, '6M': 180, '1Y': 365 } as const;

export function CoinPrice({ config, expanded }: WidgetProps) {
  const symbol = config.coin ?? 'BTC';
  const { data, isPending, isError } = useCoin(symbol);
  const [range, setRange] = useState<keyof typeof RANGE_DAYS>(expanded ? '1Y' : '3M');
  const days = RANGE_DAYS[range];
  const view = useMemo(() => data && { date: tail(data.ohlcv.date, days), close: tail(data.ohlcv.close, days) }, [data, days]);
  const change = view && view.close.length > 1 ? view.close[view.close.length - 1] / view.close[0] - 1 : null;
  useWidgetExport(useMemo(() => view && {
    table: seriesTable({ date: view.date, close_usd: view.close }),
    json: { symbol, range, latest: view.close[view.close.length - 1], change_over_range: change, weekly_closes: view.close.filter((_, i) => i % 7 === 0) },
  }, [view, symbol, range, change]));
  const option = useCallback((c: ChartColors) => {
    const color = (change ?? 0) >= 0 ? c.positive : c.negative;
    return {
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => usd(v) },
      grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
      xAxis: timeAxis(view?.date ?? [], c),
      yAxis: { type: 'value', scale: true, axisLabel: { color: c.muted, formatter: (v: number) => usd(v) } },
      series: [{ name: symbol, type: 'line', data: view?.close, showSymbol: false, lineStyle: { width: 2, color }, itemStyle: { color }, areaStyle: { color, opacity: 0.1 } }],
    };
  }, [view, change, symbol]);
  const last = view?.close[view.close.length - 1];
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {data && (
        <div className="h-full flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p><span className="text-xl font-bold tabular-nums">{usd(last)}</span> <span className={`text-sm font-medium ${toneClass(change)}`}>{pct(change)} ({range})</span></p>
            <div role="group" aria-label="Time range" className="inline-flex rounded-md border text-xs" data-no-expand>
              {(Object.keys(RANGE_DAYS) as (keyof typeof RANGE_DAYS)[]).map((r) => (
                <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r}
                  className={`px-2 py-0.5 first:rounded-l-md last:rounded-r-md ${range === r ? 'bg-accent text-on-accent font-semibold' : 'hover:bg-surface-2'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 min-h-0 mt-1">
            <FillChart option={option} label={`${symbol} closing price over ${range}, ${pct(change)}`} />
          </div>
        </div>
      )}
    </WidgetStatus>
  );
}

export function CoinSentiment({ config, expanded }: WidgetProps) {
  const symbol = config.coin ?? 'BTC';
  const { data, isPending, isError } = useCoin(symbol);
  const days = expanded ? 365 : 90;
  const view = useMemo(() => data && { date: tail(data.features.date, days), sentiment: tail(data.features.sentiment, days) }, [data, days]);
  useWidgetExport(useMemo(() => view && { table: seriesTable(view), json: { symbol, last_14_days: { date: tail(view.date, 14), sentiment: tail(view.sentiment, 14) } } }, [view, symbol]));
  const option = useCallback((c: ChartColors) => ({
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => num(v, 3) },
    grid: { left: 8, right: 8, top: 12, bottom: 8, containLabel: true },
    xAxis: { ...timeAxis(view?.date ?? [], c), boundaryGap: true },
    yAxis: { type: 'value', min: -1, max: 1, splitNumber: 4 },
    series: [{
      name: `${symbol} sentiment`, type: 'bar',
      data: (view?.sentiment ?? []).map((v) => ({ value: v, itemStyle: { color: (v ?? 0) >= 0 ? c.positive : c.negative } })),
    }],
  }), [view, symbol]);
  const hasAny = view?.sentiment.some((v) => v != null);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {hasAny ? <FillChart option={option} label={`Daily news sentiment for ${symbol} over ${days} days`} /> : <Empty>No news about {symbol} in this period.</Empty>}
    </WidgetStatus>
  );
}

export function CoinRisk({ config, expanded }: WidgetProps) {
  const symbol = config.coin ?? 'BTC';
  const { data, isPending, isError } = useCoin(symbol);
  const days = expanded ? 365 : 180;
  const view = useMemo(() => data && {
    date: tail(data.features.date, days), volatility_14: tail(data.features.volatility_14, days), drawdown: tail(data.features.drawdown, days),
  }, [data, days]);
  useWidgetExport(useMemo(() => view && {
    table: seriesTable(view),
    json: { symbol, latest_volatility_14: view.volatility_14[view.volatility_14.length - 1], latest_drawdown: view.drawdown[view.drawdown.length - 1], worst_drawdown: Math.min(...view.drawdown.map((d) => d ?? 0)) },
  }, [view, symbol]));
  const option = useCallback((c: ChartColors) => ({
    legend: { show: true, top: 0, right: 0 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => pctPlain(v) },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: timeAxis(view?.date ?? [], c),
    yAxis: { type: 'value', axisLabel: { color: c.muted, formatter: (v: number) => pctPlain(v, 0) } },
    series: [
      { name: 'Volatility (14 d, annualised)', type: 'line', data: view?.volatility_14, showSymbol: false, lineStyle: { width: 2 } },
      { name: 'Drawdown from peak', type: 'line', data: view?.drawdown, showSymbol: false, lineStyle: { width: 1.5 }, areaStyle: { opacity: 0.12 }, itemStyle: { color: c.negative } },
    ],
  }), [view]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      <FillChart option={option} label={`${symbol} rolling volatility and drawdown over ${days} days`} />
    </WidgetStatus>
  );
}

/** Growth of $1 for the five largest coins. Always five hooks, so the hook order is stable. */
export function CumulativeTop5({ expanded }: WidgetProps) {
  const index = useCoinsIndex();
  const top = useMemo(() => [...(index.data?.coins ?? [])].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)).slice(0, 5).map((c) => c.symbol), [index.data]);
  const q = [useCoin(top[0] ?? null), useCoin(top[1] ?? null), useCoin(top[2] ?? null), useCoin(top[3] ?? null), useCoin(top[4] ?? null)];
  const days = expanded ? 365 : 90;
  const loaded = q.every((x) => x.data) && top.length === 5;
  const view = useMemo(() => {
    if (!loaded) return null;
    const date = tail(q[0].data!.features.date, days);
    const series = q.map((x) => {
      const byDate = new Map(x.data!.features.date.map((d, i) => [d, x.data!.features.return[i]]));
      return { symbol: x.data!.symbol, values: cumulative(date.map((d) => byDate.get(d) ?? null)).map((v) => v - 1) };
    });
    return { date, series };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, days, ...q.map((x) => x.data)]);
  useWidgetExport(useMemo(() => view && {
    table: seriesTable({ date: view.date, ...Object.fromEntries(view.series.map((s) => [s.symbol, s.values])) }),
    json: { period_days: days, total_return: Object.fromEntries(view.series.map((s) => [s.symbol, s.values[s.values.length - 1]])) },
  }, [view, days]));
  const option = useCallback((c: ChartColors) => ({
    legend: { show: true, top: 0, right: 0, type: 'scroll' },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => pct(v) },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: timeAxis(view?.date ?? [], c),
    yAxis: { type: 'value', axisLabel: { color: c.muted, formatter: (v: number) => pct(v, 0) } },
    series: (view?.series ?? []).map((s) => ({ name: s.symbol, type: 'line', data: s.values, showSymbol: false, lineStyle: { width: 1.8 } })),
  }), [view]);
  const error = index.isError || q.some((x) => x.isError);
  return (
    <WidgetStatus loading={!view && !error} error={error}>
      <FillChart option={option} label={`Cumulative returns over ${days} days for ${top.join(', ')}`} />
    </WidgetStatus>
  );
}
