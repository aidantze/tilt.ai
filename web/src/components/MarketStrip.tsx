import { useCallback, useRef } from 'react';
import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import { useMarket } from '../api';
import type { Market } from '../api';
import Chart, { downloadDataUrl, type ChartHandle } from './charts/Chart';
import type { ChartColors } from './charts/chartTheme';
import { SkeletonCard } from './ui/Skeleton';

const pct = (x: number | null | undefined, digits = 1) =>
  x == null ? '–' : `${x > 0 ? '+' : ''}${(x * 100).toFixed(digits)}%`;
const price = (x: number) =>
  x >= 1 ? x.toLocaleString(undefined, { maximumFractionDigits: 2 }) : x.toPrecision(3);

function sentimentTone(label: Market['sentiment']['label']) {
  if (label.includes('Greed')) return 'text-positive';
  if (label.includes('Fear')) return 'text-negative';
  return 'text-neutral';
}

function SentimentCard({ market }: { market: Market }) {
  const chartRef = useRef<ChartHandle>(null);
  const s = market.sentiment;
  const days = s.series.date.slice(-90);
  const values = s.series.market.slice(-90);
  const option = useCallback((c: ChartColors) => ({
    grid: { left: 8, right: 8, top: 8, bottom: 24, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => (v == null ? '–' : v.toFixed(3)) },
    xAxis: { type: 'category', data: days, boundaryGap: false, axisLabel: { color: c.muted, hideOverlap: true } },
    yAxis: { type: 'value', min: -1, max: 1, splitNumber: 2, axisLabel: { color: c.muted } },
    series: [{
      name: 'Market sentiment', type: 'line', data: values, showSymbol: false, connectNulls: true,
      lineStyle: { width: 2, color: c.accent }, areaStyle: { color: c.accent, opacity: 0.12 },
      markLine: { silent: true, symbol: 'none', data: [{ yAxis: 0 }], lineStyle: { color: c.line, type: 'dashed' }, label: { show: false } },
    }],
  }), [days, values]);

  const save = () => {
    const url = chartRef.current?.toPng();
    if (url) downloadDataUrl(url, `tilt-market-sentiment-${market.as_of.slice(0, 10)}.png`);
  };

  return (
    <section className="bg-surface rounded-lg shadow p-4 lg:col-span-2" aria-labelledby="sentiment-heading">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="sentiment-heading" className="text-sm font-semibold text-muted">Market news sentiment</h2>
          <p className="mt-1 flex items-baseline gap-2">
            <span className={`text-2xl font-bold ${sentimentTone(s.label)}`}>{s.label}</span>
            <span className="text-sm text-muted">
              {s.latest == null ? '–' : s.latest.toFixed(2)} · {s.articles_24h} articles in 24 h
            </span>
          </p>
        </div>
        <button type="button" onClick={save} className="p-2 rounded hover:bg-surface-2 text-muted" aria-label="Download sentiment chart as PNG" title="Download PNG">
          <Download size={16} aria-hidden="true" />
        </button>
      </div>
      <Chart
        ref={chartRef}
        option={option}
        height={160}
        ariaLabel={`Line chart of daily market news sentiment over the last ${days.length} days, latest ${s.latest?.toFixed(2) ?? 'unknown'}`}
      />
    </section>
  );
}

function MoversCard({ title, rows, up }: { title: string; rows: Market['top_gainers']; up: boolean }) {
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <section className="bg-surface rounded-lg shadow p-4" aria-label={title}>
      <h2 className="text-sm font-semibold text-muted flex items-center gap-1.5">
        <Icon size={16} aria-hidden="true" className={up ? 'text-positive' : 'text-negative'} /> {title}
      </h2>
      <table className="w-full mt-2 text-sm">
        <thead className="sr-only"><tr><th>Coin</th><th>Price (USD)</th><th>24 h change</th></tr></thead>
        <tbody>
          {rows.slice(0, 5).map((r) => (
            <tr key={r.symbol} className="border-t first:border-t-0">
              <td className="py-1.5 font-semibold" title={r.name}>{r.symbol}</td>
              <td className="py-1.5 text-right text-muted tabular-nums">${price(r.close)}</td>
              <td className={`py-1.5 text-right font-medium tabular-nums ${(r.return_1d ?? 0) >= 0 ? 'text-positive' : 'text-negative'}`}>
                {pct(r.return_1d)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Live headline numbers from market.json: sentiment trend, breadth and the day's movers. */
export default function MarketStrip() {
  const { data, isPending, isError } = useMarket();
  if (isError) {
    return (
      <p role="alert" className="bg-surface rounded-lg shadow p-4 text-sm text-muted">
        Live market data couldn't be loaded right now. Try again in a few minutes.
      </p>
    );
  }
  if (isPending || !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <SkeletonCard height={160} className="lg:col-span-2" />
        <SkeletonCard height={150} />
        <SkeletonCard height={150} />
      </div>
    );
  }
  const b = data.breadth;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        As of {new Date(data.as_of).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}: <span className="text-positive font-medium">{b.up_24h} up</span>,{' '}
        <span className="text-negative font-medium">{b.down_24h} down</span> of {b.total} tracked coins.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <SentimentCard market={data} />
        <MoversCard title="Top gainers (24 h)" rows={data.top_gainers} up />
        <MoversCard title="Top losers (24 h)" rows={data.top_losers} up={false} />
      </div>
    </div>
  );
}

