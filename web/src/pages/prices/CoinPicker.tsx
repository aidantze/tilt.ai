import { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { CoinsIndex } from '../../api';
import { usd } from '../../lib/format';

type Coin = CoinsIndex['coins'][number];

/** Matches by code or name: exact code first, then code prefix, then name prefix or contains. */
export function matchCoins(coins: Coin[], query: string, limit = 50): Coin[] {
  const q = query.trim().toLowerCase();
  const byRank = [...coins].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  if (!q) return byRank.slice(0, limit);
  const score = (c: Coin) => {
    const sym = c.symbol.toLowerCase(); const name = c.name.toLowerCase();
    if (sym === q) return 0;
    if (sym.startsWith(q)) return 1;
    if (name.startsWith(q)) return 2;
    if (name.split(/\s+/).some((w) => w.startsWith(q))) return 3;
    if (name.includes(q)) return 4;
    return Infinity;
  };
  return byRank.map((c) => ({ c, s: score(c) })).filter((x) => x.s < Infinity).sort((a, b) => a.s - b.s).slice(0, limit).map((x) => x.c);
}

/** Search box with a dropdown of tracked coins. */
export default function CoinPicker({ coins, onPick }: { coins: Coin[]; onPick: (symbol: string) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => matchCoins(coins, query), [coins, query]);

  const pick = (c: Coin) => { onPick(c.symbol); setQuery(''); setOpen(false); input.current?.blur(); };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  return (
    <div className="relative w-full sm:w-80">
      <label htmlFor={`${listId}-input`} className="sr-only">Find a coin by name or code</label>
      <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        ref={input} id={`${listId}-input`} type="text" value={query} autoComplete="off"
        placeholder={`Search ${coins.length} coins, e.g. ETH or Solana`}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        className="w-full pl-10 pr-9 py-2.5 rounded-lg border bg-surface focus:outline-none focus:ring-2 focus:ring-accent"
      />
      <ChevronDown size={16} aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
      {open && (
        <ul id={listId} role="listbox" aria-label="Coins" className="absolute z-30 mt-1 w-full max-h-80 overflow-auto rounded-lg border bg-surface shadow-lg py-1">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-muted">No coin matches “{query}”.</li>}
          {results.map((c, i) => (
            <li key={c.symbol} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }} onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer ${i === active ? 'bg-surface-2' : ''}`}>
              {c.image_url ? <img src={c.image_url} alt="" width={20} height={20} className="rounded-full" /> : <span className="h-5 w-5 rounded-full bg-surface-2" />}
              <span className="font-semibold">{c.symbol}</span>
              <span className="text-muted truncate flex-1">{c.name}</span>
              <span className="tabular-nums text-xs text-muted">{usd(c.close)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
