import { useCallback, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Copy, Download, FileSpreadsheet, Info, Maximize2, Trash2, X } from 'lucide-react';
import TiltBird from '../components/TiltBird';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../app/auth';
import { askTiltee } from '../lib/tiltee';
import { widgetTitle } from './catalog';
import { WidgetExportContext, type WidgetExport } from './exportContext';
import { copyCsv, downloadCsv, downloadPng, widgetImageForAi } from './exporters';
import SettingPicker from './SettingPicker';
import WidgetMenu from './WidgetMenu';
import type { WidgetConfig, WidgetDef } from './types';

interface Props {
  def: WidgetDef;
  config: WidgetConfig;
  onConfigChange?: (c: WidgetConfig) => void;
  editMode?: boolean;
  expanded?: boolean;
  /** Mobile edit mode: this widget is picked up and can be moved or resized. */
  armed?: boolean;
  onExpand?: () => void;
  onRemove?: () => void;
  className?: string;
  style?: CSSProperties;
}

const INTERACTIVE = 'button, a, select, input, textarea, label, [data-no-expand]';

/** Card around every widget: title, setting picker, ⋯ menu, edit controls, click to expand. */
export default function WidgetFrame({ def, config, onConfigChange, editMode = false, expanded = false, armed = false, onExpand, onRemove, className = '', style }: Props) {
  const node = useRef<HTMLElement>(null);
  const exportData = useRef<WidgetExport>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const notify = useToast();
  const { isLoggedIn } = useAuth();
  const title = widgetTitle(def, config);
  const { Component } = def;

  const sink = useCallback((d: WidgetExport) => { exportData.current = d; }, []);

  const onClick = (e: MouseEvent) => {
    if (editMode || expanded || !onExpand) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    onExpand();
  };

  const png = async () => {
    if (!node.current) return;
    try { await downloadPng(node.current, title); } catch { notify('Couldn’t create the image. Try again.'); }
  };
  const csv = () => {
    const t = exportData.current.table;
    if (t) downloadCsv(t, title); else notify('This widget has no data to download yet.');
  };
  const copy = async () => {
    const t = exportData.current.table;
    if (!t) { notify('This widget has no data to copy yet.'); return; }
    try { await copyCsv(t); notify('Data copied. Paste it into a spreadsheet.'); } catch { notify('Your browser blocked copying.'); }
  };
  const ask = async () => {
    if (!isLoggedIn) { notify('Log in to ask TILT-ee about this widget.'); return; }
    let image: string | undefined;
    try { image = node.current ? await widgetImageForAi(node.current) : undefined; } catch { image = undefined; }
    const sent = askTiltee({ prompt: 'Summarise this widget.', image, data: exportData.current.json ?? null, source: title });
    if (!sent) notify('TILT-ee isn’t available right now.');
  };

  const items = [
    { label: 'View full screen', icon: <Maximize2 size={16} />, onSelect: () => onExpand?.(), hidden: expanded || !onExpand },
    { label: 'Ask TILT-ee to summarise', icon: <TiltBird size={16} />, onSelect: ask },
    { label: 'Download PNG', icon: <Download size={16} />, onSelect: png },
    { label: 'Download data (CSV)', icon: <FileSpreadsheet size={16} />, onSelect: csv },
    { label: 'Copy data', icon: <Copy size={16} />, onSelect: copy },
    { label: 'About this widget', icon: <Info size={16} />, onSelect: () => notify(def.description) },
    { label: 'Remove widget', icon: <Trash2 size={16} />, onSelect: () => onRemove?.(), danger: true, hidden: !onRemove || expanded },
  ];

  const ring = editMode
    ? armed ? 'border-2 border-emerald-500 ring-4 ring-emerald-500/30' : 'border-2 border-emerald-500'
    : 'border border-line';

  return (
    <article
      ref={node}
      aria-label={title}
      onClick={onClick}
      style={style}
      className={`group relative h-full flex flex-col bg-surface rounded-xl shadow-sm ${ring} ${menuOpen ? 'z-20' : ''}
        ${!editMode && !expanded && onExpand ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}
        ${editMode ? 'select-none' : ''} ${className}`}
    >
      {editMode && onRemove && (
        <button
          type="button"
          onClick={onRemove}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          aria-label={`Remove ${title}`}
          data-export-ignore
          className="no-drag absolute -top-2.5 -left-2.5 z-10 h-7 w-7 rounded-full bg-negative text-white shadow flex items-center justify-center hover:scale-110 transition-transform"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
      <header className={`flex items-center gap-2 px-4 pt-3 pb-1 ${expanded ? 'pr-14' : ''}`}>
        <h3 className="flex-1 min-w-0 truncate text-sm font-semibold" title={title}>{onConfigChange && def.setting && !editMode ? def.title : title}</h3>
        {onConfigChange && !editMode && <span className="no-drag"><SettingPicker def={def} config={config} onChange={onConfigChange} label={def.title} /></span>}
        {!editMode && <span className="no-drag"><WidgetMenu items={items} label={title} onOpenChange={setMenuOpen} /></span>}
      </header>
      <div className={`@container flex-1 min-h-0 px-4 pb-3 ${expanded ? 'overflow-auto' : 'overflow-auto'} ${editMode ? 'pointer-events-none' : ''}`}>
        <WidgetExportContext.Provider value={sink}>
          <Component config={config} expanded={expanded} />
        </WidgetExportContext.Provider>
      </div>
    </article>
  );
}
