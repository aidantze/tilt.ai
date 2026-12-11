import type { ReactNode } from 'react';
import { useTheme } from '../../app/theme';
import { seriesColors } from '../../components/charts/chartTheme';
import { AlertCircle } from 'lucide-react';
import Chart from '../../components/charts/Chart';
import type { ChartColors } from '../../components/charts/chartTheme';
import type { ChartOption } from '../../components/charts/echarts';

/** Loading shimmer or a short error, sized to fill the widget body. */
export function WidgetStatus({ loading, error, children }: { loading: boolean; error?: boolean; children?: ReactNode }) {
  if (error) {
    return (
      <div role="alert" className="h-full min-h-[80px] flex flex-col items-center justify-center gap-2 text-sm text-muted text-center p-4">
        <AlertCircle size={20} aria-hidden="true" />
        Couldn&apos;t load this data. It will retry automatically.
      </div>
    );
  }
  if (loading) {
    return (
      <div role="status" aria-label="Loading" className="h-full min-h-[80px] flex flex-col gap-2">
        <div className="skeleton h-4 w-1/3" />
        <div className="skeleton flex-1 w-full" />
      </div>
    );
  }
  return <>{children}</>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="h-full min-h-[60px] flex items-center justify-center text-sm text-muted text-center p-4">{children}</div>;
}

/** Chart that fills the widget body. */
export function FillChart({ option, label }: { option: (c: ChartColors) => ChartOption; label: string }) {
  return <div className="h-full min-h-[120px]"><Chart option={option} height="100%" ariaLabel={label} /></div>;
}

/** Tiny inline line chart for tables. Colour follows the overall direction. */
export function Sparkline({ values, width = 80, height = 24 }: { values: (number | null)[]; width?: number; height?: number }) {
  const xs = values.filter((v): v is number => v != null);
  if (xs.length < 2) return <span className="text-muted text-xs">–</span>;
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const span = hi - lo || 1;
  const pts = xs.map((v, i) => `${((i / (xs.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - lo) / span) * (height - 4)).toFixed(1)}`);
  const up = xs[xs.length - 1] >= xs[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={up ? 'text-positive' : 'text-negative'}>
      <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Common pieces of a time-series chart option. */
export function timeAxis(dates: string[], c: ChartColors) {
  return { type: 'category', data: dates, boundaryGap: false, axisLabel: { color: c.muted, hideOverlap: true } };
}

export const STRATEGY_IDS = ['EW', 'OLS', 'RIDGE', 'GBR'] as const;
export type StrategyId = (typeof STRATEGY_IDS)[number];
export const STRATEGY_NAMES: Record<StrategyId, string> = {
  EW: 'Equal weight', OLS: 'Linear (OLS)', RIDGE: 'Ridge', GBR: 'Gradient boosting',
};

/** Each strategy's chart colour in the current theme (charts colour series in STRATEGY_IDS order). */
export function useStrategyColors(): Record<StrategyId, string> {
  const { mode, palette } = useTheme();
  const colors = seriesColors(mode === 'dark', palette === 'grayscale');
  return Object.fromEntries(STRATEGY_IDS.map((id, i) => [id, colors[i % colors.length]])) as Record<StrategyId, string>;
}
