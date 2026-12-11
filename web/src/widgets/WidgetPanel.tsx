import { useState } from 'react';
import { WIDGET_BY_TYPE } from './catalog';
import ExpandedWidget from './ExpandedWidget';
import WidgetFrame from './WidgetFrame';
import type { WidgetConfig } from './types';

/** A catalogue widget in a fixed page layout (Prices, Strategies): same card, menu and
 * full-screen view as on the dashboard, but not movable. Size it with `className`. */
export default function WidgetPanel({ type, config = {}, className = 'h-80' }: { type: string; config?: WidgetConfig; className?: string }) {
  const [open, setOpen] = useState(false);
  const def = WIDGET_BY_TYPE[type];
  if (!def) return null;
  return (
    <div className={className}>
      <WidgetFrame def={def} config={config} onExpand={() => setOpen(true)} />
      <ExpandedWidget type={open ? type : null} config={config} onClose={() => setOpen(false)} />
    </div>
  );
}
