import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useCoinsIndex, useNewsLatest } from '../api';
import { buildResults, type ResultKind } from '../lib/search';
import { STRATEGY_IDS, STRATEGY_NAMES } from '../widgets/library/shared';

const KIND_LABEL: Record<ResultKind, string> = { 'news-search': 'Search', price: 'Price', strategy: 'Strategy', news: 'News' };
const KIND_STYLE: Record<ResultKind, string> = {
  'news-search': 'bg-surface-2 text-muted',
  price: 'bg-accent/15 text-accent-fg',
  strategy: 'bg-positive/15 text-positive',
  news: 'bg-neutral-fill/25 text-neutral',
};

/** Header search (combobox): coins, strategies and headlines, with "Search news for …" first. Press / to focus. */
export default function GlobalSearch({ onDark = false, onNavigate }: { onDark?: boolean; onNavigate?: () => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const navigate = useNavigate();
  const coins = useCoinsIndex();
  const news = useNewsLatest();

  const results = useMemo(() => buildResults(query, {
    coins: coins.data?.coins.map((c) => ({ symbol: c.symbol, name: c.name })) ?? [],
    strategies: STRATEGY_IDS.map((id) => ({ id, label: STRATEGY_NAMES[id] })),
    articles: news.data?.articles.map((a) => ({ id: a.id, title: a.title, source: a.source })) ?? [],
  }), [query, coins.data, news.data]);

  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  const go = (i: number) => {
    const r = results[i];
    if (!r) return;
    navigate(r.to);
    setOpen(false);
    setQuery('');
    input.current?.blur();
    onNavigate?.();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(active); }
    else if (e.key === 'Escape') { if (open) { e.stopPropagation(); setOpen(false); } else { setQuery(''); } }
  };

  const showList = open && results.length > 0;
  return (
    <div ref={box} className="relative w-full" role="search">
      <Search size={15} aria-hidden="true" className={`absolute left-3 top-1/2 -translate-y-1/2 ${onDark ? 'text-white/60' : 'text-muted'}`} />
      <input
        ref={input}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${listId}-${active}` : undefined}
        aria-label="Search coins, strategies and news"
        placeholder="Search coins, strategies, news"
        autoComplete="off"
        spellCheck={false}
        className={`w-full pl-9 pr-8 py-1.5 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-accent ${onDark ? 'bg-white/10 text-white placeholder:text-white/50 border border-white/15' : 'bg-surface-2 text-fg placeholder:text-muted border'}`}
      />
      <kbd aria-hidden="true" className={`hidden lg:block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] px-1.5 rounded border ${onDark ? 'border-white/20 text-white/50' : 'text-muted'}`}>/</kbd>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Search results" className="absolute right-0 left-0 lg:left-auto lg:w-[28rem] mt-1.5 z-50 max-h-[70vh] overflow-auto py-1 bg-surface text-fg border rounded-xl shadow-2xl">
          {results.map((r, i) => (
            <li
              key={`${r.kind}-${r.to}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); go(i); }}
              className={`flex items-center gap-3 px-3 py-2 cursor-pointer text-sm ${i === active ? 'bg-surface-2' : ''}`}
            >
              <span className={`shrink-0 w-16 text-center text-[10px] font-bold uppercase tracking-wide rounded px-1.5 py-0.5 ${KIND_STYLE[r.kind]}`}>{KIND_LABEL[r.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${r.kind === 'news-search' ? 'font-semibold' : ''}`}>{r.label}</span>
                {r.kind === 'news' && r.sublabel && <span className="block text-xs text-muted truncate">{r.sublabel}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
