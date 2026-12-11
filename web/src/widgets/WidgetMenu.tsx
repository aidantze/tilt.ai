import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface MenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  hidden?: boolean;
}

/** The ⋯ menu: opens on click or Enter, arrow keys move, Esc closes, focus returns to the button. */
export default function WidgetMenu({ items, label, onOpenChange }: { items: MenuItem[]; label: string; onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const visible = items.filter((i) => !i.hidden);

  const set = (v: boolean) => { setOpen(v); onOpenChange?.(v); };

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) set(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const els = Array.from(list.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.stopPropagation(); set(false); button.current?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); els[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); els[els.length - 1]?.focus(); }
    else if (e.key === 'Tab') set(false);
  };

  return (
    <div className="relative" data-export-ignore data-no-expand>
      <button
        ref={button}
        type="button"
        onClick={() => set(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Options for ${label}`}
        className="p-1.5 rounded-md text-muted hover:text-fg hover:bg-surface-2"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={list}
          id={id}
          role="menu"
          aria-label={`${label} options`}
          onKeyDown={onKey}
          className="absolute right-0 top-full mt-1 z-30 w-60 py-1 bg-surface text-fg border rounded-lg shadow-xl animate-[fade-in_100ms_ease-out]"
        >
          {visible.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => { set(false); item.onSelect(); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-surface-2 focus:bg-surface-2 focus:outline-none ${item.danger ? 'text-negative' : ''}`}
            >
              <span className="shrink-0 opacity-80" aria-hidden="true">{item.icon}</span>{item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
