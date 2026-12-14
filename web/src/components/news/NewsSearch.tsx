import { useId, useMemo, useRef, useState } from 'react';
import { Coins, Newspaper, Search, Type } from 'lucide-react';
import type { IndexArticle } from '../../api';
import { matchSources } from '../../lib/newsFilters';

export type SearchPick = { kind: 'term' | 'source' | 'coin'; value: string };
type Option = SearchPick & { label: string; sub?: string; group?: string };

/** News search box. Typing offers: search headlines for the text, search providers matching the
 * text, then matching providers and coins by name. Each pick becomes a filter. */
export default function NewsSearch({ articles, coins, onPick }: { articles: IndexArticle[]; coins: string[]; onPick: (p: SearchPick) => void }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);

  const options = useMemo<Option[]>(() => {
    const t = text.trim();
    if (!t) return [];
    const sources = matchSources(articles, t, 20);
    const out: Option[] = [
      { kind: 'term', value: t, label: `Search for “${t}”`, sub: 'In headlines, summaries and tags' },
      { kind: 'source', value: t, label: `Search for providers matching “${t}”`,
        sub: sources.length ? `${sources.length === 20 ? '20+' : sources.length} ${sources.length === 1 ? 'provider' : 'providers'}` : 'No providers match' },
    ];
    for (const s of sources.slice(0, 4)) {
      if (s.name.toLowerCase() !== t.toLowerCase() || sources.length > 1) out.push({ kind: 'source', value: s.name, label: s.name, sub: `${s.count} ${s.count === 1 ? 'story' : 'stories'}`, group: 'Providers' });
    }
    const up = t.toUpperCase();
    const coinHits = ['MARKET', ...coins].filter((c) => c.startsWith(up) || (up.length >= 3 && c.includes(up))).slice(0, 4);
    for (const c of coinHits) out.push({ kind: 'coin', value: c, label: c === 'MARKET' ? 'Market-wide stories' : c, sub: 'Coin', group: 'Coins' });
    return out;
  }, [text, articles, coins]);

  const pick = (o: Option) => { onPick({ kind: o.kind, value: o.value }); setText(''); setOpen(false); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };
  const icon = (k: Option['kind']) => (k === 'term' ? <Type size={16} /> : k === 'source' ? <Newspaper size={16} /> : <Coins size={16} />);

  return (
    <div className="relative w-full lg:w-96">
      <label htmlFor={`${listId}-input`} className="sr-only">Search news</label>
      <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        ref={input} id={`${listId}-input`} type="search" value={text} autoComplete="off"
        placeholder="Search headlines, providers or coins"
        role="combobox" aria-expanded={open && options.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => { setText(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        className="w-full pl-10 pr-3 py-2.5 rounded-lg border bg-surface focus:outline-none focus:ring-2 focus:ring-accent"
      />
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Search suggestions" className="absolute z-30 mt-1 w-full max-h-96 overflow-auto rounded-lg border bg-surface shadow-lg py-1">
          {options.map((o, i) => (
            <li key={`${o.kind}-${o.group ?? ''}-${o.value}`} role="none" className="contents">
              {o.group && o.group !== options[i - 1]?.group && (
                <p role="presentation" className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted border-t mt-1">{o.group}</p>
              )}
              <div id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setActive(i)}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer ${i === active ? 'bg-surface-2' : ''}`}>
                <span className="text-muted shrink-0" aria-hidden="true">{icon(o.kind)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-medium break-words">{o.label}</span>
                  {o.sub && <span className="block text-xs text-muted">{o.sub}</span>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
