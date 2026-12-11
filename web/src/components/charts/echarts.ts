/** ECharts set up once, with only the parts we use (keeps the bundle small).
 * Add chart types and components here as widgets need them. */
import * as echarts from 'echarts/core';
import { BarChart, CandlestickChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, RadarComponent,
  TitleComponent, TooltipComponent, VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  BarChart, CandlestickChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, ScatterChart,
  DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, RadarComponent,
  TitleComponent, TooltipComponent, VisualMapComponent, CanvasRenderer,
]);

export { echarts };
export type { EChartsCoreOption as ChartOption, ECharts } from 'echarts/core';
