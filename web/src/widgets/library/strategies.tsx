import { useCallback, useMemo } from 'react';
import { Check, Minus } from 'lucide-react';
import { useStrategies } from '../../api';
import type { Strategies } from '../../api';
import type { ChartColors } from '../../components/charts/chartTheme';
import { num, pct, pctPlain, toneClass } from '../../lib/format';
import { seriesTable } from '../../lib/csv';
import { histogram, monthlyReturns, returnsFromEquity } from '../../lib/stats';
import { useWidgetExport } from '../exportContext';
import type { WidgetProps } from '../types';
import { Empty, FillChart, STRATEGY_IDS, STRATEGY_NAMES, timeAxis, useStrategyColors, WidgetStatus, type StrategyId } from './shared';

const disclaimerOf = (s?: Strategies) => s?.disclaimer ?? 'Backtested research output. Not investment advice.';

function Disclaimer({ data }: { data?: Strategies }) {
  return <p className="text-[11px] text-muted mt-1">{disclaimerOf(data)}</p>;
}

function useStrategySeries(pick: (s: Strategies) => { date: string[]; values: Record<StrategyId, (number | null)[]> }) {
  const { data, isPending, isError } = useStrategies();
  const view = useMemo(() => (data ? pick(data) : null), [data, pick]);
  return { data, view, isPending, isError };
}

/** True when another strategy is highlighted, so this one is drawn greyed out. */
const dimmed = (id: string, highlight?: string) => Boolean(highlight && highlight !== id);

function lineOption(view: { date: string[]; values: Record<StrategyId, (number | null)[]> } | null, fmt: (v: number) => string, c: ChartColors, highlight?: string) {
  return {
    legend: { show: true, top: 0, right: 0, type: 'scroll' },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => (v == null ? '–' : fmt(v)) },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: timeAxis(view?.date ?? [], c),
    yAxis: { type: 'value', scale: true, axisLabel: { color: c.muted, formatter: fmt } },
    series: STRATEGY_IDS.map((id, i) => {
      const dim = dimmed(id, highlight);
      return {
        name: STRATEGY_NAMES[id], type: 'line', data: view?.values[id], showSymbol: false, connectNulls: true, z: dim ? 1 : 3,
        lineStyle: { width: highlight === id ? 3 : id === 'EW' ? 2.5 : 1.6, type: id === 'EW' ? 'dashed' : 'solid', opacity: dim ? 0.45 : 1 },
        // Explicit colours: ECharts only hands palette colours to series without one, so
        // greying some would otherwise shift everyone else's colour.
        itemStyle: { color: dim ? c.muted : c.series[i % c.series.length] },
      };
    }),
  };
}

const pickEquity = (s: Strategies) => ({
  date: s.equity_curves.date,
  values: Object.fromEntries(STRATEGY_IDS.map((id) => [id, s.equity_curves[id].map((v) => (v == null ? null : v - 1))])) as Record<StrategyId, (number | null)[]>,
});

export function EquityCurves({ config }: WidgetProps) {
  const { data, view, isPending, isError } = useStrategySeries(pickEquity);
  useWidgetExport(useMemo(() => view && {
    table: seriesTable({ date: view.date, ...view.values }),
    json: { test_window: data?.test_window, total_return: Object.fromEntries(STRATEGY_IDS.map((id) => [id, view.values[id][view.values[id].length - 1]])), disclaimer: disclaimerOf(data) },
  }, [view, data]));
  const option = useCallback((c: ChartColors) => lineOption(view, (v) => pct(v, 0), c, config.highlight), [view, config.highlight]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      <div className="h-full flex flex-col">
        <div className="flex-1 min-h-0"><FillChart option={option} label="Cumulative returns of each strategy compared with the equal-weight benchmark" /></div>
        <Disclaimer data={data} />
      </div>
    </WidgetStatus>
  );
}

const pickSharpe = (s: Strategies) => ({ date: s.rolling.date, values: s.rolling.sharpe_30d });
const pickVol = (s: Strategies) => ({ date: s.rolling.date, values: s.rolling.vol_30d });

export function RollingSharpe({ config }: WidgetProps) {
  const { view, isPending, isError } = useStrategySeries(pickSharpe);
  useWidgetExport(useMemo(() => view && { table: seriesTable({ date: view.date, ...view.values }), json: { latest_30d_sharpe: Object.fromEntries(STRATEGY_IDS.map((id) => [id, view.values[id][view.values[id].length - 1]])) } }, [view]));
  const option = useCallback((c: ChartColors) => lineOption(view, (v) => v.toFixed(1), c, config.highlight), [view, config.highlight]);
  return <WidgetStatus loading={isPending} error={isError}><FillChart option={option} label="30-day rolling Sharpe ratio for each strategy" /></WidgetStatus>;
}

export function RollingVol({ config }: WidgetProps) {
  const { view, isPending, isError } = useStrategySeries(pickVol);
  useWidgetExport(useMemo(() => view && { table: seriesTable({ date: view.date, ...view.values }), json: { latest_30d_vol: Object.fromEntries(STRATEGY_IDS.map((id) => [id, view.values[id][view.values[id].length - 1]])) } }, [view]));
  const option = useCallback((c: ChartColors) => lineOption(view, (v) => pctPlain(v, 0), c, config.highlight), [view, config.highlight]);
  return <WidgetStatus loading={isPending} error={isError}><FillChart option={option} label="30-day rolling annualised volatility for each strategy" /></WidgetStatus>;
}

export function StrategyMetrics({ config, expanded }: WidgetProps) {
  const { data, isPending, isError } = useStrategies();
  const colors = useStrategyColors();
  useWidgetExport(useMemo(() => data && {
    table: {
      columns: ['strategy', 'total_return', 'ann_return', 'ann_vol', 'sharpe', 'sortino', 'max_drawdown', 'hit_rate', 'days', 'direction_accuracy'],
      rows: data.strategies.map((s) => [s.id, s.metrics.total_return, s.metrics.ann_return, s.metrics.ann_vol, s.metrics.sharpe, s.metrics.sortino, s.metrics.max_drawdown, s.metrics.hit_rate, s.metrics.days, s.model_fit?.direction_accuracy ?? null]),
    },
    json: { strategies: data.strategies, cost_bps: data.cost_bps, test_window: data.test_window, disclaimer: data.disclaimer },
  }, [data]));
  const best = useMemo(() => {
    const xs = data?.strategies.map((s) => s.metrics.sharpe ?? -Infinity) ?? [];
    return data?.strategies[xs.indexOf(Math.max(...xs))]?.id;
  }, [data]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {data && (
        <div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted text-right">
                <th scope="col" className="py-1.5 text-left font-medium">Strategy</th>
                <th scope="col" className="py-1.5 font-medium">Total</th>
                <th scope="col" className="py-1.5 font-medium">Sharpe</th>
                <th scope="col" className="py-1.5 font-medium">Max DD</th>
                <th scope="col" className="py-1.5 font-medium hidden @[420px]:table-cell">Ann. vol</th>
                <th scope="col" className="py-1.5 font-medium hidden @[520px]:table-cell">Sortino</th>
                <th scope="col" className="py-1.5 font-medium hidden @[600px]:table-cell">Hit rate</th>
                {expanded && <th scope="col" className="py-1.5 font-medium">Direction acc.</th>}
              </tr>
            </thead>
            <tbody>
              {data.strategies.map((s) => (
                <tr key={s.id} className={`border-t text-right tabular-nums ${dimmed(s.id, config.highlight) ? 'opacity-50' : ''}`}
                  style={config.highlight === s.id ? { backgroundColor: `${colors[s.id]}26` } : undefined}>
                  <th scope="row" className="py-1.5 text-left font-semibold">
                    {STRATEGY_NAMES[s.id]}{s.id === best && <span className="ml-1.5 text-[10px] font-semibold uppercase text-accent-fg">Best Sharpe</span>}
                  </th>
                  <td className={`py-1.5 ${toneClass(s.metrics.total_return)}`}>{pct(s.metrics.total_return)}</td>
                  <td className="py-1.5">{num(s.metrics.sharpe)}</td>
                  <td className="py-1.5 text-negative">{pctPlain(s.metrics.max_drawdown)}</td>
                  <td className="py-1.5 hidden @[420px]:table-cell">{pctPlain(s.metrics.ann_vol)}</td>
                  <td className="py-1.5 hidden @[520px]:table-cell">{num(s.metrics.sortino)}</td>
                  <td className="py-1.5 hidden @[600px]:table-cell">{pctPlain(s.metrics.hit_rate)}</td>
                  {expanded && <td className="py-1.5">{pctPlain(s.model_fit?.direction_accuracy)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] text-muted mt-2">
            Test period {data.test_window.from} to {data.test_window.to}, {data.cost_bps} bps cost per trade. {data.disclaimer}
          </p>
        </div>
      )}
    </WidgetStatus>
  );
}

/** Each metric scaled 0..1 across strategies (higher is better), so shapes are comparable. */
export function StrategyRadar({ config }: WidgetProps) {
  const { data, isPending, isError } = useStrategies();
  const axes = useMemo(() => {
    if (!data) return null;
    const defs: [string, (m: Strategies['strategies'][number]['metrics']) => number | null, boolean][] = [
      ['Return', (m) => m.ann_return, true], ['Sharpe', (m) => m.sharpe, true], ['Sortino', (m) => m.sortino, true],
      ['Hit rate', (m) => m.hit_rate, true], ['Low drawdown', (m) => m.max_drawdown, true], ['Low volatility', (m) => m.ann_vol, false],
    ];
    const scaled = data.strategies.map((s) => ({ id: s.id, values: [] as number[] }));
    defs.forEach(([, get, higherBetter]) => {
      const raw = data.strategies.map((s) => get(s.metrics) ?? 0);
      const lo = Math.min(...raw); const hi = Math.max(...raw);
      raw.forEach((v, i) => {
        const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
        scaled[i].values.push(Number((0.1 + 0.9 * (higherBetter ? t : 1 - t)).toFixed(3)));
      });
    });
    return { names: defs.map((d) => d[0]), scaled };
  }, [data]);
  useWidgetExport(useMemo(() => axes && {
    table: { columns: ['strategy', ...axes.names], rows: axes.scaled.map((s) => [s.id, ...s.values]) },
    json: { note: 'Each metric scaled 0.1-1 across strategies; higher is better.', ...axes },
  }, [axes]));
  const option = useCallback((c: ChartColors) => ({
    legend: { show: true, bottom: 0, type: 'scroll' },
    tooltip: { trigger: 'item' },
    radar: {
      indicator: (axes?.names ?? []).map((name) => ({ name, max: 1 })), radius: '62%', center: ['50%', '48%'],
      axisName: { color: c.muted }, splitLine: { lineStyle: { color: c.line } }, splitArea: { show: false }, axisLine: { lineStyle: { color: c.line } },
    },
    series: [{
      type: 'radar', symbolSize: 4,
      data: (axes?.scaled ?? []).map((s) => {
        const dim = dimmed(s.id, config.highlight);
        const color = c.series[STRATEGY_IDS.indexOf(s.id) % c.series.length];
        return {
          name: STRATEGY_NAMES[s.id], value: s.values, z: dim ? 1 : 3,
          areaStyle: { opacity: config.highlight === s.id ? 0.25 : dim ? 0.02 : 0.08 },
          lineStyle: { width: config.highlight === s.id ? 3 : 1.5, opacity: dim ? 0.4 : 1 },
          itemStyle: { color: dim ? c.muted : color },
        };
      }),
    }],
  }), [axes, config.highlight]);
  return <WidgetStatus loading={isPending} error={isError}><FillChart option={option} label="Radar chart comparing strategies on return, risk and hit rate" /></WidgetStatus>;
}

export function MonthlyReturns({ config }: WidgetProps) {
  const { data, isPending, isError } = useStrategies();
  const grid = useMemo(() => {
    if (!data) return null;
    const per = STRATEGY_IDS.map((id) => monthlyReturns(data.equity_curves.date, returnsFromEquity(data.equity_curves[id])));
    const months = per[0].map((m) => m.month);
    return { months, rows: per.map((list) => list.map((m) => m.ret)) };
  }, [data]);
  useWidgetExport(useMemo(() => grid && {
    table: { columns: ['month', ...STRATEGY_IDS], rows: grid.months.map((m, i) => [m, ...grid.rows.map((r) => r[i])]) },
    json: { months: grid.months, returns: Object.fromEntries(STRATEGY_IDS.map((id, i) => [id, grid.rows[i]])) },
  }, [grid]));
  const option = useCallback((c: ChartColors) => {
    const all = grid?.rows.flat() ?? [0];
    const m = Math.max(0.01, ...all.map(Math.abs));
    return {
      tooltip: { formatter: (p: { value: [number, number, number] }) => `${STRATEGY_NAMES[STRATEGY_IDS[p.value[1]]]} · ${grid?.months[p.value[0]]}: ${pct(p.value[2])}` },
      grid: { left: 8, right: 8, top: 8, bottom: 40, containLabel: true },
      xAxis: { type: 'category', data: grid?.months, splitArea: { show: false }, axisLabel: { color: c.muted } },
      yAxis: {
        type: 'category', data: STRATEGY_IDS.map((id) => id),
        axisLabel: { color: c.fg, formatter: (id: string) => (id === config.highlight ? `{hl|${id}}` : dimmed(id, config.highlight) ? `{dim|${id}}` : id), rich: { hl: { fontWeight: 'bold', color: c.series[STRATEGY_IDS.indexOf(config.highlight as StrategyId)] ?? c.accent }, dim: { color: c.muted } } },
      },
      visualMap: { min: -m, max: m, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 80, text: ['', ''], inRange: { color: [c.negative, c.surface, c.positive] }, textStyle: { color: c.muted }, formatter: (v: number) => pct(v, 0) },
      series: [{
        type: 'heatmap', data: (grid?.rows ?? []).flatMap((r, y) => r.map((v, x) => [x, y, Number(v.toFixed(4))])),
        label: { show: true, color: c.fg, fontSize: 10, formatter: (p: { value: [number, number, number] }) => pct(p.value[2], 0) },
        itemStyle: { borderColor: c.surface, borderWidth: 2 },
      }],
    };
  }, [grid, config.highlight]);
  return <WidgetStatus loading={isPending} error={isError}><FillChart option={option} label="Heatmap of monthly returns for each strategy" /></WidgetStatus>;
}

export function ReturnDistribution({ config }: WidgetProps) {
  const { data, isPending, isError } = useStrategies();
  const hist = useMemo(() => {
    if (!data) return null;
    const rets = STRATEGY_IDS.map((id) => returnsFromEquity(data.equity_curves[id]));
    const xs = rets.flat().filter((v): v is number => v != null);
    if (!xs.length) return null;
    const lim = Math.min(0.15, Math.max(...xs.map(Math.abs)));
    const per = rets.map((r) => histogram(r, 24, [-lim, lim]));
    const centers = per[0].edges.slice(0, -1).map((e, i) => (e + per[0].edges[i + 1]) / 2);
    return { centers, counts: per.map((h) => h.counts) };
  }, [data]);
  useWidgetExport(useMemo(() => hist && {
    table: { columns: ['bin_center', ...STRATEGY_IDS], rows: hist.centers.map((c, i) => [c, ...hist.counts.map((h) => h[i])]) },
    json: { note: 'Counts of daily returns per bin', ...hist },
  }, [hist]));
  const option = useCallback((c: ChartColors) => ({
    legend: { show: true, top: 0, right: 0, type: 'scroll' },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: { type: 'category', data: hist?.centers.map((v) => pct(v, 1)), axisLabel: { color: c.muted, hideOverlap: true } },
    yAxis: { type: 'value', name: 'Days', minInterval: 1 },
    series: STRATEGY_IDS.map((id, i) => ({
      name: STRATEGY_NAMES[id], type: 'bar', barGap: '-100%', data: hist?.counts[i], z: dimmed(id, config.highlight) ? 1 : 3,
      itemStyle: dimmed(id, config.highlight) ? { opacity: 0.25, color: c.muted } : { opacity: config.highlight === id ? 0.85 : 0.55, color: c.series[i % c.series.length] },
    })),
  }), [hist, config.highlight]);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {hist ? <FillChart option={option} label="Overlaid histograms of daily returns for each strategy" /> : <Empty>No returns yet.</Empty>}
    </WidgetStatus>
  );
}

export function StrategyCorrelation() {
  const { data, isPending, isError } = useStrategies();
  const corr = data?.correlation;
  useWidgetExport(useMemo(() => corr && {
    table: { columns: ['', ...corr.labels], rows: corr.labels.map((l, i) => [l, ...corr.matrix[i]]) },
    json: corr,
  }, [corr]));
  const option = useCallback((c: ChartColors) => ({
    tooltip: { formatter: (p: { value: [number, number, number] }) => `${corr?.labels[p.value[0]]} / ${corr?.labels[p.value[1]]}: ${num(p.value[2])}` },
    grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: true },
    xAxis: { type: 'category', data: corr?.labels, axisLabel: { color: c.fg } },
    yAxis: { type: 'category', data: corr?.labels, axisLabel: { color: c.fg }, inverse: true },
    visualMap: { show: false, min: -1, max: 1, inRange: { color: [c.negative, c.surface, c.accent] } },
    series: [{
      type: 'heatmap',
      data: (corr?.matrix ?? []).flatMap((row, y) => row.map((v, x) => [x, y, v ?? 0])),
      label: { show: true, color: c.fg, formatter: (p: { value: [number, number, number] }) => num(p.value[2]) },
      itemStyle: { borderColor: c.surface, borderWidth: 2 },
    }],
  }), [corr]);
  return <WidgetStatus loading={isPending} error={isError}><FillChart option={option} label="Correlation matrix of daily strategy returns" /></WidgetStatus>;
}

export function CurrentSignals({ config, expanded }: WidgetProps) {
  const { data, isPending, isError } = useStrategies();
  const colors = useStrategyColors();
  const rows = useMemo(() => {
    const by = new Map<string, Set<string>>();
    for (const s of data?.current_signals ?? []) {
      if (!by.has(s.symbol)) by.set(s.symbol, new Set());
      by.get(s.symbol)!.add(s.strategy);
    }
    return [...by].map(([symbol, set]) => ({ symbol, set })).sort((a, b) => b.set.size - a.set.size || a.symbol.localeCompare(b.symbol));
  }, [data]);
  const models = ['OLS', 'RIDGE', 'GBR'] as const;
  useWidgetExport(useMemo(() => ({
    table: { columns: ['symbol', ...models], rows: rows.map((r) => [r.symbol, ...models.map((m) => (r.set.has(m) ? 1 : 0))]) },
    json: { signal_date: data?.signal_date, holdings: Object.fromEntries(models.map((m) => [m, rows.filter((r) => r.set.has(m)).map((r) => r.symbol)])), disclaimer: disclaimerOf(data) },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [rows, data]));
  const shown = expanded ? rows : rows.slice(0, 20);
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {rows.length === 0 ? <Empty>No model is holding any coin today.</Empty> : (
        <div>
          <p className="text-xs text-muted mb-1">Coins each model would hold for {data?.signal_date}. {rows.length} coins in total.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-muted"><th scope="col" className="py-1 text-left font-medium">Coin</th>{models.map((m) => <th key={m} scope="col" className={`py-1 font-medium ${config.highlight === m ? 'font-bold' : ''}`} style={config.highlight === m ? { color: colors[m] } : undefined}>{m}</th>)}</tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.symbol} className="border-t">
                  <th scope="row" className="py-1 text-left font-semibold">{r.symbol}</th>
                  {models.map((m) => (
                    <td key={m} className={`py-1 text-center ${dimmed(m, config.highlight) ? 'opacity-40' : ''}`} style={config.highlight === m ? { backgroundColor: `${colors[m]}1f` } : undefined}>
                      {r.set.has(m)
                        ? <Check size={16} className="inline text-positive" aria-label="Held" />
                        : <Minus size={14} className="inline text-muted/50" aria-label="Not held" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!expanded && rows.length > shown.length && <p className="text-xs text-muted mt-1">+{rows.length - shown.length} more. Expand to see all.</p>}
          <Disclaimer data={data} />
        </div>
      )}
    </WidgetStatus>
  );
}

