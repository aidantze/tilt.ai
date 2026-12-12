import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { echarts, type ChartOption, type ECharts } from './echarts';
import { baseOption, readChartColors, type ChartColors } from './chartTheme';
import { useTheme } from '../../app/theme';

export interface ChartHandle {
  /** PNG of the chart as a data URL, drawn on the current theme's card colour. */
  toPng: (pixelRatio?: number) => string | null;
  instance: () => ECharts | null;
}

interface Props {
  /** Build the option from theme colours, so the chart restyles when the theme changes. */
  option: (colors: ChartColors) => ChartOption;
  height?: number | string;
  className?: string;
  /** Accessible description; charts are images to screen readers. */
  ariaLabel: string;
}

/** Thin ECharts wrapper: resizes with its box, follows the theme, and can export a PNG. */
const Chart = forwardRef<ChartHandle, Props>(function Chart({ option, height = 300, className = '', ariaLabel }, ref) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts | null>(null);
  const { mode, palette, swapUpDown } = useTheme();

  useEffect(() => {
    if (!el.current) return;
    const instance = echarts.init(el.current, undefined, { renderer: 'canvas' });
    chart.current = instance;
    const ro = new ResizeObserver(() => instance.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); instance.dispose(); chart.current = null; };
  }, []);

  useEffect(() => {
    const instance = chart.current;
    if (!instance) return;
    const colors = readChartColors();
    instance.setOption({ ...baseOption(colors) }, { notMerge: true });
    instance.setOption(option(colors));
  }, [option, mode, palette, swapUpDown]);

  useImperativeHandle(ref, () => ({
    toPng: (pixelRatio = 2) =>
      chart.current?.getDataURL({ type: 'png', pixelRatio, backgroundColor: readChartColors().surface }) ?? null,
    instance: () => chart.current,
  }), []);

  return <div ref={el} role="img" aria-label={ariaLabel} className={className} style={{ height, width: '100%' }} />;
});

export default Chart;

/** Save a data URL as a file. */
export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
