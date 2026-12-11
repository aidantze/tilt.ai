import type { ComponentType } from 'react';

export type WidgetCategory = 'Market' | 'Coins' | 'Strategies' | 'News' | 'AI';
export const CATEGORIES: WidgetCategory[] = ['Market', 'Coins', 'Strategies', 'News', 'AI'];

/** Per-instance settings a user can change (only some widgets have one). */
export interface WidgetConfig {
  /** Coin symbol, or 'MARKET' for the whole market where allowed. */
  coin?: string;
  /** News topic: 'ALL', 'MARKET' or a coin symbol. */
  topic?: string;
  /** Strategy id to emphasise (the others are greyed out). Set by the Strategies page. */
  highlight?: string;
}

export interface WidgetProps {
  config: WidgetConfig;
  /** True in the full-screen view: widgets may show more rows or detail. */
  expanded: boolean;
}

/** Shape used for the little illustration in the Add widget window. */
export type PreviewKind = 'line' | 'multiline' | 'bar' | 'hbar' | 'table' | 'gauge' | 'list' | 'heatmap' | 'text' | 'radar' | 'donut' | 'histogram';

export interface WidgetDef {
  type: string;
  title: string;
  description: string;
  category: WidgetCategory;
  /** Default and minimum size in grid units (8 columns on wide screens; rows are 60 px). */
  size: { w: number; h: number };
  min: { w: number; h: number };
  /** Which setting the widget has, if any; shown as a picker in its header. */
  setting?: 'coin' | 'coin-or-market' | 'topic';
  defaultConfig?: WidgetConfig;
  preview: PreviewKind;
  Component: ComponentType<WidgetProps>;
}

export interface WidgetInstance {
  id: string;
  type: string;
  config: WidgetConfig;
}
