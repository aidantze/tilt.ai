import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import Modal from '../components/ui/Modal';
import { WIDGETS } from './catalog';
import { CATEGORIES, type WidgetCategory } from './types';
import WidgetPreview from './WidgetPreview';

type Filter = WidgetCategory | 'All';

/** Large picker: categories on the left, widgets with a preview and size on the right. */
export default function AddWidgetModal({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (type: string) => void }) {
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WIDGETS.filter((w) => (filter === 'All' || w.category === filter) && (!q || `${w.title} ${w.description}`.toLowerCase().includes(q)));
  }, [filter, query]);
  const count = (c: Filter) => (c === 'All' ? WIDGETS.length : WIDGETS.filter((w) => w.category === c).length);

  return (
    <Modal open={open} onClose={onClose} title="Add a widget" size="max-w-5xl">
      <div className="flex flex-col md:flex-row gap-6 min-h-[60vh]">
        <nav aria-label="Widget categories" className="md:w-48 shrink-0">
          <div className="relative mb-3">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              data-autofocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a widget"
              aria-label="Find a widget"
              className="w-full pl-8 pr-2 py-1.5 text-sm rounded-md border bg-surface focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <ul className="flex md:flex-col gap-1 overflow-x-auto">
            {(['All', ...CATEGORIES] as Filter[]).map((c) => (
              <li key={c}>
                <button
                  type="button"
                  onClick={() => setFilter(c)}
                  aria-pressed={filter === c}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm whitespace-nowrap ${filter === c ? 'bg-accent/15 text-accent-fg font-semibold' : 'text-muted hover:bg-surface-2 hover:text-fg'}`}
                >
                  {c}<span className="text-xs opacity-70">{count(c)}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex-1 min-w-0">
          {list.length === 0 ? <p className="text-sm text-muted p-6 text-center">No widgets match “{query}”.</p> : (
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((w) => (
                <li key={w.type}>
                  <button
                    type="button"
                    onClick={() => onAdd(w.type)}
                    className="group w-full h-full text-left rounded-xl border-2 border-line hover:border-accent focus-visible:border-accent p-3 transition-colors flex flex-col"
                  >
                    <div className="h-20 rounded-lg bg-surface-2 p-2"><WidgetPreview kind={w.preview} /></div>
                    <div className="mt-2 flex items-start justify-between gap-2">
                      <span className="font-semibold text-sm">{w.title}</span>
                      <span className="shrink-0 text-[10px] font-semibold text-muted border rounded px-1 py-0.5" title={`${w.size.w} of 8 columns wide, ${w.size.h} rows tall`}>
                        {w.size.w}×{w.size.h}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted flex-1">{w.description}</p>
                    <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent-fg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                      <Plus size={12} aria-hidden="true" /> Add to dashboard
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
