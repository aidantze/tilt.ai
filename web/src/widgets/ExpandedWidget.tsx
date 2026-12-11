import Modal from '../components/ui/Modal';
import { WIDGET_BY_TYPE, widgetTitle } from './catalog';
import WidgetFrame from './WidgetFrame';
import type { WidgetConfig } from './types';

/** Full-screen view of a widget, with its ⋯ menu and setting picker. */
export default function ExpandedWidget({ type, config, onConfigChange, onClose }: {
  type: string | null; config: WidgetConfig; onConfigChange?: (c: WidgetConfig) => void; onClose: () => void;
}) {
  const def = type ? WIDGET_BY_TYPE[type] : null;
  return (
    <Modal open={Boolean(def)} onClose={onClose} title={def ? widgetTitle(def, config) : ''} size="max-w-6xl" hideTitle>
      {def && (
        <div className="h-[75vh] -mx-2 -mb-2 pt-4">
          <WidgetFrame def={def} config={config} onConfigChange={onConfigChange} expanded className="!shadow-none !border-0" />
        </div>
      )}
    </Modal>
  );
}
