/** Chart colours read from the CSS theme variables, so charts follow light/dark/grayscale. */
const v = (name: string) => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim();
  return raw ? `rgb(${raw.split(/\s+/).join(',')})` : '#888';
};

export interface ChartColors {
  fg: string; muted: string; line: string; surface: string;
  accent: string; positive: string; negative: string; neutral: string;
  /** Softer in-between shades for gradients (gauges), following the red/green swap. */
  positiveSoft: string; negativeSoft: string;
  series: string[];
}

/** Categorical palette with enough contrast in both modes (checked against surface colours). */
const SERIES_LIGHT = ['#0077B6', '#E07A00', '#2A9D5B', '#C2185B', '#6A4FC2', '#8A6D00', '#00838F', '#5D6D7E'];
const SERIES_DARK = ['#4FC3F7', '#FFB74D', '#81C784', '#F48FB1', '#B39DDB', '#E6CF6A', '#4DD0E1', '#B0BEC5'];
const SERIES_GRAY = ['#27272A', '#71717A', '#A1A1AA', '#52525B', '#3F3F46', '#D4D4D8'];

/** The categorical series colours for a theme (strategy colours use the same order). */
export function seriesColors(dark: boolean, gray: boolean): string[] {
  return gray ? (dark ? [...SERIES_GRAY].reverse() : SERIES_GRAY) : dark ? SERIES_DARK : SERIES_LIGHT;
}

export function readChartColors(): ChartColors {
  const root = document.documentElement;
  const dark = root.classList.contains('dark');
  const gray = root.getAttribute('data-palette') === 'grayscale';
  const swapped = root.getAttribute('data-updown') === 'swapped';
  const greenSoft = gray ? '#A1A1AA' : '#7CC27C';
  const redSoft = gray ? '#52525B' : '#E8915A';
  return {
    fg: v('fg'), muted: v('muted'), line: v('line'), surface: v('surface'),
    accent: v('accent-fg'), positive: v('positive'), negative: v('negative'), neutral: v('neutral'),
    positiveSoft: swapped ? redSoft : greenSoft, negativeSoft: swapped ? greenSoft : redSoft,
    series: seriesColors(dark, gray),
  };
}

/** Defaults merged under every chart's own options. */
export function baseOption(c: ChartColors) {
  const axis = {
    axisLine: { lineStyle: { color: c.line } },
    axisTick: { lineStyle: { color: c.line } },
    axisLabel: { color: c.muted },
    splitLine: { lineStyle: { color: c.line, opacity: 0.6 } },
    nameTextStyle: { color: c.muted },
  };
  return {
    color: c.series,
    backgroundColor: 'transparent',
    textStyle: { color: c.fg, fontFamily: 'inherit' },
    grid: { left: 48, right: 16, top: 32, bottom: 32, containLabel: true },
    legend: { show: false, textStyle: { color: c.fg }, inactiveColor: c.line },
    tooltip: { backgroundColor: c.surface, borderColor: c.line, textStyle: { color: c.fg } },
    xAxis: axis,
    yAxis: axis,
  };
}
