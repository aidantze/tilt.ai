import { useCallback, useMemo, useState } from 'react';
import type { CoinDetail } from '../../api';
import Chart from '../../components/charts/Chart';
import type { ChartColors } from '../../components/charts/chartTheme';
import { pct, toneClass, usd } from '../../lib/format';
import { tail } from '../../lib/stats';

export const RANGES = { '7D': 7, '1M': 30, '3M': 90, '1Y': 365 } as const;
export type Range = keyof typeof RANGES;

const compactUsd = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(0)}M` : `$${(v / 1e3).toFixed(0)}K`);

/** Market chart: candlesticks where we have daily open/high/low (Kraken coins), otherwise an
 * area chart of closes; daily volume underneath. (No in-chart zoom: it captures the page's
 * scroll wheel. The range buttons zoom instead.) */
export default function PriceChart({ data, hasCandles }: { data: CoinDetail; hasCandles: boolean }) {
  const [range, setRange] = useState<Range>('3M');
  const [style, setStyle] = useState<'candles' | 'line'>('candles');
  const candles = hasCandles && style === 'candles';
  const days = RANGES[range];
  const v = useMemo(() => {
    const o = data.ohlcv;
    return {
      date: tail(o.date, days), open: tail(o.open, days), high: tail(o.high, days), low: tail(o.low, days),
      close: tail(o.close, days), volume: tail(o.volume_usd, days),
    };
  }, [data, days]);
  const first = v.close[0];
  const last = v.close[v.close.length - 1];
  const change = first ? last / first - 1 : null;
  const hasVolume = v.volume.some((x) => x != null);

  const option = useCallback((c: ChartColors) => {
    const up = (change ?? 0) >= 0 ? c.positive : c.negative;
    const priceGrid = { left: 8, right: 8, top: 12, height: hasVolume ? '66%' : '84%', containLabel: true };
    const volGrid = { left: 8, right: 8, top: '78%', bottom: 8, containLabel: true };
    const axis = (gridIndex: number, show: boolean) => ({
      type: 'category', data: v.date, gridIndex, boundaryGap: candles, axisLabel: { show, color: c.muted, hideOverlap: true }, axisTick: { show }, axisLine: { lineStyle: { color: c.line } },
    });
    const price = candles
      ? {
        name: data.symbol, type: 'candlestick',
        data: v.date.map((_, i) => [v.open[i] ?? '-', v.close[i], v.low[i] ?? '-', v.high[i] ?? '-']),
        itemStyle: { color: c.positive, color0: c.negative, borderColor: c.positive, borderColor0: c.negative },
      }
      : { name: data.symbol, type: 'line', data: v.close, showSymbol: false, lineStyle: { width: 2, color: up }, itemStyle: { color: up }, areaStyle: { color: up, opacity: 0.12 } };
    return {
      animation: false,
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'cross', link: [{ xAxisIndex: 'all' }] },
        formatter: (ps: { dataIndex: number }[]) => {
          const i = ps[0]?.dataIndex ?? 0;
          const rows = candles
            ? [['Open', usd(v.open[i])], ['High', usd(v.high[i])], ['Low', usd(v.low[i])], ['Close', usd(v.close[i])]]
            : [['Close', usd(v.close[i])]];
          if (v.volume[i] != null) rows.push(['Volume', compactUsd(v.volume[i] as number)]);
          return `<b>${v.date[i]}</b><br/>${rows.map(([k, x]) => `${k}: <b>${x}</b>`).join('<br/>')}`;
        },
      },
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: hasVolume ? [priceGrid, volGrid] : [priceGrid],
      xAxis: hasVolume ? [axis(0, false), axis(1, true)] : [axis(0, true)],
      yAxis: [
        { type: 'value', scale: true, gridIndex: 0, axisLabel: { color: c.muted, formatter: (x: number) => usd(x) }, splitLine: { lineStyle: { color: c.line, opacity: 0.6 } } },
        ...(hasVolume ? [{ type: 'value', gridIndex: 1, splitNumber: 2, axisLabel: { color: c.muted, formatter: compactUsd }, splitLine: { show: false } }] : []),
      ],
      series: [
        price,
        ...(hasVolume ? [{
          name: 'Volume', type: 'bar', xAxisIndex: 1, yAxisIndex: 1,
          data: v.volume.map((x, i) => ({ value: x, itemStyle: { color: (v.close[i] >= (v.close[i - 1] ?? v.close[i]) ? c.positive : c.negative), opacity: 0.45 } })),
        }] : []),
      ],
    };
  }, [v, candles, change, hasVolume, data.symbol]);

  const btn = (on: boolean) => `px-2.5 py-1 first:rounded-l-md last:rounded-r-md ${on ? 'bg-accent text-on-accent font-semibold' : 'hover:bg-surface-2'}`;
  return (
    <section aria-label={`${data.symbol} price chart`} className="bg-surface rounded-xl border shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className={`font-semibold ${toneClass(change)}`}>{pct(change)}</span>
          <span className="text-muted"> over {range === '7D' ? '7 days' : range === '1M' ? '1 month' : range === '3M' ? '3 months' : '1 year'}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {hasCandles && (
            <div role="group" aria-label="Chart style" className="inline-flex rounded-md border text-xs">
              <button type="button" className={btn(style === 'candles')} aria-pressed={style === 'candles'} onClick={() => setStyle('candles')}>Candles</button>
              <button type="button" className={btn(style === 'line')} aria-pressed={style === 'line'} onClick={() => setStyle('line')}>Line</button>
            </div>
          )}
          <div role="group" aria-label="Time range" className="inline-flex rounded-md border text-xs">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <button key={r} type="button" className={btn(range === r)} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 h-[340px] sm:h-[420px]">
        <Chart option={option} height="100%" ariaLabel={`${data.symbol} ${candles ? 'daily candlestick' : 'closing price'} chart over ${range}, ${pct(change)}`} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {hasCandles ? 'Daily candles from Kraken.' : 'Daily closing prices from CoinGecko (open, high and low aren’t available for this coin).'}
        {data.ohlcv.partial_last && ' Today’s bar is still forming.'}
      </p>
    </section>
  );
}
