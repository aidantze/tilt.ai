import { useSyncExternalStore } from 'react';
import type { ResponsiveLayouts } from 'react-grid-layout';
import { WIDGET_BY_TYPE } from './catalog';
import { COLS, findFreeSpot, flow, type Breakpoint } from './layout';
import type { WidgetConfig, WidgetInstance } from './types';

/** The logged-in dashboard, kept in memory: it survives page changes but resets on reload,
 * as the prototype brief asks (no persistence). */
export interface DashboardState {
  instances: WidgetInstance[];
  layouts: ResponsiveLayouts<Breakpoint>;
}

const DEFAULT_MEMBER: [string, WidgetConfig?][] = [
  ['market-sentiment'], ['fear-greed', { coin: 'MARKET' }], ['breadth'],
  ['top-movers'], ['top-news', { topic: 'ALL' }],
  ['coin-price', { coin: 'BTC' }], ['ai-summary'],
  ['equity-curves'], ['strategy-metrics'],
  ['coin-table'],
];

/** The fixed dashboard for visitors who aren't logged in. */
export const DEFAULT_PUBLIC: [string, WidgetConfig?][] = [
  ['market-sentiment'], ['fear-greed', { coin: 'MARKET' }], ['breadth'],
  ['top-movers'], ['top-news', { topic: 'ALL' }],
  ['coin-table'],
];

let seq = 0;
const newId = (type: string) => `${type}-${++seq}`;

export function buildDashboard(spec: [string, WidgetConfig?][]): DashboardState {
  const instances = spec.map(([type, config]) => ({ id: newId(type), type, config: config ?? WIDGET_BY_TYPE[type].defaultConfig ?? {} }));
  const sizes = instances.map((i) => WIDGET_BY_TYPE[i.type].size);
  const lg = flow(sizes, COLS.lg).map((b, k) => {
    const def = WIDGET_BY_TYPE[instances[k].type];
    return { i: instances[k].id, ...b, minW: def.min.w, minH: def.min.h };
  });
  return { instances, layouts: { lg } };
}

let state: DashboardState = buildDashboard(DEFAULT_MEMBER);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (next: DashboardState) => { state = next; emit(); };

export const dashboardStore = {
  get: () => state,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  setLayouts(layouts: ResponsiveLayouts<Breakpoint>) { set({ ...state, layouts }); },
  setConfig(id: string, config: WidgetConfig) {
    set({ ...state, instances: state.instances.map((i) => (i.id === id ? { ...i, config } : i)) });
  },
  remove(id: string) {
    const layouts = Object.fromEntries(Object.entries(state.layouts).map(([bp, l]) => [bp, (l ?? []).filter((it) => it.i !== id)])) as DashboardState['layouts'];
    set({ instances: state.instances.filter((i) => i.id !== id), layouts });
  },
  /** Adds a widget in the first free spot of every known breakpoint layout. Returns its id. */
  add(type: string): string {
    const def = WIDGET_BY_TYPE[type];
    const id = newId(type);
    const layouts = { ...state.layouts };
    (Object.keys(COLS) as Breakpoint[]).forEach((bp) => {
      const current = layouts[bp];
      if (!current) return;
      const w = Math.min(def.size.w, COLS[bp]);
      const spot = findFreeSpot([...current], w, def.size.h, COLS[bp]);
      layouts[bp] = [...current, { i: id, ...spot, w, h: def.size.h, minW: Math.min(def.min.w, COLS[bp]), minH: def.min.h }];
    });
    set({ instances: [...state.instances, { id, type, config: def.defaultConfig ?? {} }], layouts });
    return id;
  },
  reset() { set(buildDashboard(DEFAULT_MEMBER)); },
};

export function useDashboard(): DashboardState {
  return useSyncExternalStore(dashboardStore.subscribe, dashboardStore.get, dashboardStore.get);
}
