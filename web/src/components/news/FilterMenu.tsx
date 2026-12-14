import { useEffect, useRef, useState } from 'react';
import { Check, ListFilter } from 'lucide-react';
import { MOODS, RANGES, type Mood, type NewsFilters, type RangeKey } from '../../lib/newsFilters';
import { sentimentTone } from '../../lib/format';

/** "Add filter" button with a panel of coin, sentiment, date and provider filters.
 * Picks toggle on and off; several in one group match any of them. */
export default function FilterMenu({ filters, coins, sources, onChange }: {
  filters: NewsFilters; coins: string[]; sources: { name: string; count: number }[]; onChange: (f: NewsFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chip = (on: boolean, label: React.ReactNode, onClick: () => void, key: string) => (
    <button key={key} type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-sm whitespace-nowrap ${on ? 'bg-accent text-on-accent border-transparent font-semibold hover:brightness-110' : 'hover:bg-surface-2 hover:border-accent/60'}`}>
      {on && <Check size={14} aria-hidden="true" />}{label}
    </button>
  );
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="py-3 first:pt-0 border-b last:border-b-0">
      <legend className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">{title}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold hover:bg-surface-2 hover:border-accent/60">
        <ListFilter size={16} aria-hidden="true" /> Add filter
      </button>
      {open && (
        <div role="dialog" aria-label="Add filters" className="absolute z-30 mt-2 w-[min(92vw,26rem)] rounded-xl border bg-surface shadow-lg p-4">
          {group('Coin', [
            chip(filters.coins.includes('MARKET'), 'Market', () => onChange({ ...filters, coins: toggle(filters.coins, 'MARKET') }), 'MARKET'),
            ...coins.map((c) => chip(filters.coins.includes(c), c, () => onChange({ ...filters, coins: toggle(filters.coins, c) }), c)),
          ])}
          {group('Sentiment', MOODS.map((m) => chip(filters.moods.includes(m),
            <span className={filters.moods.includes(m) ? '' : sentimentTone(m)}>{m}</span>,
            () => onChange({ ...filters, moods: toggle<Mood>(filters.moods, m) }), m)))}
          {group('Date', [
            chip(filters.range == null, 'Any time', () => onChange({ ...filters, range: null }), 'any'),
            ...RANGES.map((r) => chip(filters.range === r.key, r.label, () => onChange({ ...filters, range: filters.range === r.key ? null : (r.key as RangeKey) }), r.key)),
          ])}
          {group('Provider', sources.map((s) => chip(filters.sources.includes(s.name), s.name, () => onChange({ ...filters, sources: toggle(filters.sources, s.name) }), s.name)))}
          <p className="pt-3 text-xs text-muted">Tip: type in the search box to find any provider or word.</p>
        </div>
      )}
    </div>
  );
}
