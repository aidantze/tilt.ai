import { useEffect, useMemo, useRef, useState } from 'react';
import { Responsive, useContainerWidth, verticalCompactor, type ResponsiveLayouts } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { WIDGET_BY_TYPE } from './catalog';
import { BREAKPOINTS, COLS, ROW_HEIGHT, type Breakpoint } from './layout';
import WidgetFrame from './WidgetFrame';
import type { WidgetConfig, WidgetInstance } from './types';

interface Props {
  instances: WidgetInstance[];
  layouts: ResponsiveLayouts<Breakpoint>;
  editMode: boolean;
  onLayoutsChange?: (l: ResponsiveLayouts<Breakpoint>) => void;
  onRemove?: (id: string) => void;
  onConfigChange: (id: string, c: WidgetConfig) => void;
  onExpand: (id: string) => void;
}

const LONG_PRESS_MS = 450;
const coarse = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Snapping, responsive grid (8 columns down to 2). In edit mode widgets drag, resize from the
 * bottom-right corner and push others aside. On touch screens a long press picks a widget up
 * first, so normal swipes still scroll the page. */
export default function DashboardGrid({ instances, layouts, editMode, onLayoutsChange, onRemove, onConfigChange, onExpand }: Props) {
  const { width, containerRef, mounted } = useContainerWidth();
  const [touch, setTouch] = useState(coarse);
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number } | null>(null);
  const firstRender = useRef(true);
  useEffect(() => { firstRender.current = false; }, []);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const on = () => setTouch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => { if (!editMode) setArmed(null); }, [editMode]);

  // Per-item drag/resize: everything in edit mode with a mouse; only the picked-up widget on touch.
  const shaped = useMemo(() => {
    const out: ResponsiveLayouts<Breakpoint> = {};
    (Object.keys(layouts) as Breakpoint[]).forEach((bp) => {
      out[bp] = (layouts[bp] ?? []).map((it) => {
        const active = editMode && (!touch || armed === it.i);
        return { ...it, isDraggable: active, isResizable: active, static: !editMode };
      });
    });
    return out;
  }, [layouts, editMode, touch, armed]);

  const pressStart = (id: string) => (e: React.PointerEvent) => {
    if (!editMode || !touch || e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setArmed(id);
      navigator.vibrate?.(15);
    }, LONG_PRESS_MS);
  };
  const pressMove = (e: React.PointerEvent) => {
    if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) window.clearTimeout(timer.current);
  };
  const pressEnd = () => { window.clearTimeout(timer.current); start.current = null; };

  return (
    <div ref={containerRef as React.RefObject<HTMLDivElement>} className={editMode ? 'dashboard-editing' : ''}>
      {editMode && touch && (
        <p className="mb-3 text-sm text-muted" role="status">
          {armed ? 'Drag to move, or drag the bottom-right corner to resize. Tap another widget to switch.' : 'Press and hold a widget to move or resize it.'}
        </p>
      )}
      {mounted && (
        <Responsive
          width={width}
          layouts={shaped}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          rowHeight={ROW_HEIGHT}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          compactor={verticalCompactor}
          dragConfig={{ enabled: editMode, cancel: '.no-drag', threshold: 4, bounded: false }}
          resizeConfig={{ enabled: editMode, handles: ['se'] }}
          onLayoutChange={(_, all) => { if (editMode) onLayoutsChange?.(all as ResponsiveLayouts<Breakpoint>); }}
        >
          {instances.map((inst, k) => {
            const def = WIDGET_BY_TYPE[inst.type];
            if (!def) return null;
            return (
              <div
                key={inst.id}
                onPointerDown={pressStart(inst.id)}
                onPointerMove={pressMove}
                onPointerUp={pressEnd}
                onPointerCancel={pressEnd}
                onContextMenu={(e) => { if (editMode && touch) e.preventDefault(); }}
              >
                <WidgetFrame
                  def={def}
                  config={inst.config}
                  onConfigChange={(c) => onConfigChange(inst.id, c)}
                  editMode={editMode}
                  armed={armed === inst.id}
                  onExpand={() => onExpand(inst.id)}
                  onRemove={onRemove ? () => onRemove(inst.id) : undefined}
                  className={firstRender.current ? 'widget-enter' : ''}
                  style={firstRender.current ? { animationDelay: `${Math.min(k, 10) * 40}ms` } : undefined}
                />
              </div>
            );
          })}
        </Responsive>
      )}
    </div>
  );
}
