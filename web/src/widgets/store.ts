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

/** [type, config, size]: the defaults set sizes so each row's widgets end level (8 columns). */
type Spec = [string, WidgetConfig?, { w: number; h: number }?][];

const DEFAULT_MEMBER: Spec = [
  ['market-sentiment', undefined, { w: 4, h: 5 }], ['fear-greed', { coin: 'MARKET' }, { w: 2, h: 5 }], ['breadth', undefined, { w: 2, h: 5 }],
  ['top-movers', undefined, { w: 4, h: 6 }], ['top-news', { topic: 'ALL' }, { w: 4, h: 6 }],
  ['coin-price', { coin: 'BTC' }, { w: 4, h: 5 }], ['ai-summary', undefined, { w: 4, h: 5 }],
  ['equity-curves', undefined, { w: 4, h: 5 }], ['strategy-metrics', undefined, { w: 4, h: 5 }],
  ['coin-table', undefined, { w: 8, h: 7 }],
];

/** The fixed dashboard for visitors who aren't logged in. */
export const DEFAULT_PUBLIC: Spec = [
  ['market-sentiment', undefined, { w: 4, h: 5 }], ['fear-greed', { coin: 'MARKET' }, { w: 2, h: 5 }], ['breadth', undefined, { w: 2, h: 5 }],
  ['top-news', { topic: 'ALL' }, { w: 4, h: 6 }], ['top-movers', undefined, { w: 4, h: 6 }],
  ['coin-table', undefined, { w: 8, h: 7 }],
];

let seq = 0;
const newId = (type: string) => `${type}-${++seq}`;

export function buildDashboard(spec: Spec): DashboardState {
  const instances = spec.map(([type, config]) => ({ id: newId(type), type, config: config ?? WIDGET_BY_TYPE[type].defaultConfig ?? {} }));
  const sizes = spec.map(([type, , size]) => size ?? WIDGET_BY_TYPE[type].size);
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
