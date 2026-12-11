import { useCallback, useMemo, useRef, useState } from 'react';
import { Copy, Download, FileSpreadsheet, Maximize2 } from 'lucide-react';
import type { CoinDetail } from '../../api';
import { useAuth } from '../../app/auth';
import Chart from '../../components/charts/Chart';
import type { ChartColors } from '../../components/charts/chartTheme';
import TiltBird from '../../components/TiltBird';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { seriesTable } from '../../lib/csv';
import { pct, toneClass, usd } from '../../lib/format';
import { askTiltee } from '../../lib/tiltee';
import { copyCsv, downloadCsv, downloadPng, widgetImageForAi } from '../../widgets/exporters';
import WidgetMenu from '../../widgets/WidgetMenu';
import { RANGE_KEYS, RANGE_WORDS, rangeIndex, type Range } from './ranges';

type Style = 'candles' | 'line';

const compactUsd = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(0)}M` : `$${(v / 1e3).toFixed(0)}K`);

interface CardProps {
  data: CoinDetail; hasCandles: boolean; expanded?: boolean; onExpand?: () => void;
  range: Range; setRange: (r: Range) => void; style: Style; setStyle: (s: Style) => void;
}

/** Market chart: candlesticks where we have daily open/high/low (Kraken coins), otherwise an
 * area chart of closes; daily volume underneath. (No in-chart zoom: it captures the page's
 * scroll wheel. The range buttons zoom instead.) */
function PriceChartCard({ data, hasCandles, expanded = false, onExpand, range, setRange, style, setStyle }: CardProps) {
  const node = useRef<HTMLElement>(null);
  const notify = useToast();
  const { isLoggedIn } = useAuth();
  const candles = hasCandles && style === 'candles';
  const v = useMemo(() => {
    const o = data.ohlcv;
    const i = rangeIndex(o.date, range);
    return {
      date: o.date.slice(i), open: o.open.slice(i), high: o.high.slice(i), low: o.low.slice(i),
      close: o.close.slice(i), volume: o.volume_usd.slice(i),
    };
  }, [data, range]);
  const first = v.close[0];
  const last = v.close[v.close.length - 1];
  const change = first ? last / first - 1 : null;
  const hasVolume = v.volume.some((x) => x != null);
  const title = `${data.symbol} price (${range})`;
  const table = useMemo(() => seriesTable({ date: v.date, open_usd: v.open, high_usd: v.high, low_usd: v.low, close_usd: v.close, volume_usd: v.volume }), [v]);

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
        // Today's bar is still forming: no open/high/low yet, so draw it from yesterday's close
        // to the live price (the tooltip still shows only what we really have).
        data: v.date.map((_, i) => {
          const c = v.close[i];
          const o = v.open[i] ?? (i > 0 ? v.close[i - 1] : c);
          return [o, c, v.low[i] ?? Math.min(o, c), v.high[i] ?? Math.max(o, c)];
        }),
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

  const png = async () => {
    if (!node.current) return;
    try { await downloadPng(node.current, title); } catch { notify('Couldn’t create the image. Try again.'); }
  };
  const copy = async () => {
    try { await copyCsv(table); notify('Data copied. Paste it into a spreadsheet.'); } catch { notify('Your browser blocked copying.'); }
  };
  const ask = async () => {
    if (!isLoggedIn) { notify('Log in to ask TILT-ee about this chart.'); return; }
    let image: string | undefined;
    try { image = node.current ? await widgetImageForAi(node.current) : undefined; } catch { image = undefined; }
    const data7 = { symbol: data.symbol, range, change_over_range: change, latest_close: last, weekly_closes: v.close.filter((_, i) => i % 7 === 0) };
    if (!askTiltee({ prompt: 'Summarise this chart.', image, data: data7, source: title })) notify('TILT-ee isn’t available right now.');
  };

  const btn = (on: boolean) => `px-2.5 py-1 first:rounded-l-md last:rounded-r-md ${on ? 'bg-accent text-on-accent font-semibold hover:brightness-110' : 'hover:bg-surface-2'}`;
  return (
    <section ref={node} aria-label={`${data.symbol} price chart`} className={`bg-surface rounded-xl p-4 sm:p-5 ${expanded ? 'h-full flex flex-col' : 'border shadow-sm'}`}>
      <div className={`flex flex-wrap items-center justify-between gap-3 ${expanded ? 'pr-12' : ''}`}>
        <p className="text-sm">
          {expanded && <span className="font-bold mr-2">{data.name} ({data.symbol})</span>}
          <span className={`font-semibold ${toneClass(change)}`}>{pct(change)}</span>
          <span className="text-muted"> over {RANGE_WORDS[range]}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {hasCandles && (
            <div role="group" aria-label="Chart style" className="inline-flex rounded-md border text-xs" data-export-ignore>
              <button type="button" className={btn(style === 'candles')} aria-pressed={style === 'candles'} onClick={() => setStyle('candles')}>Candles</button>
              <button type="button" className={btn(style === 'line')} aria-pressed={style === 'line'} onClick={() => setStyle('line')}>Line</button>
            </div>
          )}
          <div role="group" aria-label="Time range" className="inline-flex rounded-md border text-xs" data-export-ignore>
            {RANGE_KEYS.map((r) => (
              <button key={r} type="button" className={btn(range === r)} aria-pressed={range === r} onClick={() => setRange(r)}>{r}</button>
            ))}
          </div>
          <WidgetMenu label={title} items={[
            { label: 'View full screen', icon: <Maximize2 size={16} />, onSelect: () => onExpand?.(), hidden: expanded || !onExpand },
            { label: 'Ask TILT-ee to summarise', icon: <TiltBird size={16} />, onSelect: ask },
            { label: 'Download PNG', icon: <Download size={16} />, onSelect: png },
            { label: 'Download OHLCV data (CSV)', icon: <FileSpreadsheet size={16} />, onSelect: () => downloadCsv(table, `${data.symbol}-ohlcv-${range}`) },
            { label: 'Copy data', icon: <Copy size={16} />, onSelect: copy },
          ]} />
        </div>
      </div>
      <div className={`mt-3 ${expanded ? 'flex-1 min-h-0' : 'h-[340px] sm:h-[420px]'}`}>
        <Chart option={option} height="100%" ariaLabel={`${data.symbol} ${candles ? 'daily candlestick' : 'closing price'} chart over ${range}, ${pct(change)}`} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {hasCandles ? 'Daily candles from Kraken.' : 'Daily closing prices from CoinGecko (open, high and low aren’t available for this coin).'}
        {data.ohlcv.partial_last && ' Today’s bar is still forming.'}
      </p>
    </section>
  );
}

/** The chart card plus its full-screen view; both share the range and style. */
export default function PriceChart({ data, hasCandles }: { data: CoinDetail; hasCandles: boolean }) {
  const [range, setRange] = useState<Range>('3M');
  const [style, setStyle] = useState<Style>('candles');
  const [open, setOpen] = useState(false);
  const shared = { data, hasCandles, range, setRange, style, setStyle };
  return (
    <>
      <PriceChartCard {...shared} onExpand={() => setOpen(true)} />
      <Modal open={open} onClose={() => setOpen(false)} title={`${data.name} price chart`} size="max-w-6xl" hideTitle>
        <div className="h-[80vh] -mx-4 -mb-4 -mt-2"><PriceChartCard {...shared} expanded /></div>
      </Modal>
    </>
  );
}
