import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, Camera, Check, KeyRound, Lock, Moon, Palette, Sun, Trash2, User } from 'lucide-react';
import { useAuth } from '../app/auth';
import { useTheme, type Palette as PaletteName } from '../app/theme';
import Modal from '../components/ui/Modal';
import { Checkbox, inputClass } from '../components/ui/Field';
import { usePlaceholder, useToast } from '../components/ui/Toast';

const SECTIONS = [
  { id: 'account', label: 'Account', icon: User },
  { id: 'theme', label: 'Theme', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
] as const;

export const DELETE_PHRASE = 'delete-my-account';

/** Highlights the sidebar entry for the section currently in view. */
function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-90px 0px -55% 0px' },
    );
    ids.forEach((id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [ids]);
  return [active, setActive] as const;
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 bg-surface rounded-xl border shadow-sm p-6 sm:p-8">
      <h2 id={`${id}-h`} tabIndex={-1} className="text-2xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{description}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid sm:grid-cols-3 gap-2 sm:gap-6 py-4 border-t first:border-t-0 items-center">
      <p className="text-sm font-medium">{label}</p>
      <div className="sm:col-span-2">{children}</div>
    </div>
  );
}

/* ---------------- Account ---------------- */

function AccountSection() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const placeholder = usePlaceholder();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const initials = (user?.name || 'U').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  const close = () => { setConfirmOpen(false); setPhrase(''); };
  const remove = () => {
    if (phrase !== DELETE_PHRASE) return;
    close();
    logout();
    navigate('/dashboard', { replace: true });
  };

  return (
    <Section id="account" title="Account" description="Your profile and sign-in details. (Placeholders: changes aren't saved in this prototype.)">
      <Row label="Profile picture">
        <div className="flex items-center gap-4">
          <span className="h-16 w-16 rounded-full bg-brand text-white text-xl font-bold flex items-center justify-center" aria-hidden="true">{initials}</span>
          <button type="button" onClick={() => placeholder('Uploading a profile picture')} className="inline-flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-surface-2">
            <Camera size={16} aria-hidden="true" /> Change picture
          </button>
        </div>
      </Row>
      <Row label="Name">
        <div className="flex gap-2">
          <input aria-label="Name" className={inputClass} defaultValue={user?.name} readOnly />
          <button type="button" onClick={() => placeholder('Editing your name')} className="px-3 py-2 border rounded-lg text-sm hover:bg-surface-2">Edit</button>
        </div>
      </Row>
      <Row label="Email">
        <div className="flex gap-2">
          <input aria-label="Email" type="email" className={inputClass} defaultValue={user?.email} readOnly />
          <button type="button" onClick={() => placeholder('Changing your email')} className="px-3 py-2 border rounded-lg text-sm hover:bg-surface-2">Edit</button>
        </div>
      </Row>
      <Row label="Password">
        <button type="button" onClick={() => placeholder('Changing your password')} className="inline-flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-surface-2">
          <KeyRound size={16} aria-hidden="true" /> Change password
        </button>
      </Row>
      <Row label="Two-step verification">
        <p className="inline-flex items-center gap-2 text-sm"><Lock size={16} className="text-positive" aria-hidden="true" /> On, using email codes</p>
      </Row>

      <div className="mt-8 rounded-xl border-2 border-danger/50 p-5" role="region" aria-labelledby="danger-h">
        <h3 id="danger-h" className="flex items-center gap-2 font-bold text-danger"><AlertTriangle size={18} aria-hidden="true" /> Danger zone</h3>
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-muted">Permanently delete your account and everything in it. This can&apos;t be undone.</p>
          <button type="button" onClick={() => setConfirmOpen(true)} className="inline-flex items-center justify-center gap-2 shrink-0 bg-danger text-white font-semibold px-4 py-2 rounded-lg hover:opacity-90">
            <Trash2 size={16} aria-hidden="true" /> Delete account
          </button>
        </div>
      </div>

      <Modal open={confirmOpen} onClose={close} title="Delete your account?">
        <form onSubmit={(e) => { e.preventDefault(); remove(); }}>
          <p className="text-sm text-muted">
            This permanently removes your account, dashboard layouts and settings. To confirm, type{' '}
            <code className="px-1.5 py-0.5 rounded bg-surface-2 text-fg font-mono">{DELETE_PHRASE}</code> below.
          </p>
          <label htmlFor="delete-phrase" className="block text-sm font-medium mt-5 mb-1">Confirmation</label>
          <input
            id="delete-phrase"
            data-autofocus
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className={`${inputClass} font-mono`}
            placeholder={DELETE_PHRASE}
          />
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <button type="button" onClick={close} className="px-4 py-2 rounded-lg border font-semibold hover:bg-surface-2">Cancel</button>
            <button type="submit" disabled={phrase !== DELETE_PHRASE} className="px-4 py-2 rounded-lg bg-danger text-white font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed">
              Delete account
            </button>
          </div>
        </form>
      </Modal>
    </Section>
  );
}

/* ---------------- Theme ---------------- */

/** Miniature wireframe of the dashboard in a given palette and mode. */
function ThemePreview({ palette, dark, swap = false }: { palette: PaletteName; dark: boolean; swap?: boolean }) {
  const gray = palette === 'grayscale';
  const c = {
    canvas: dark ? '#1E2228' : '#F5F7FA',
    surface: dark ? '#272C34' : '#FFFFFF',
    header: gray ? (dark ? '#26262A' : '#3A3A40') : dark ? '#141B26' : '#1A2B43',
    accent: gray ? '#A1A1AA' : '#00C8FF',
    line: dark ? '#404854' : '#E2E8F0',
    rise: gray ? (dark ? '#F4F4F5' : '#27272A') : dark ? '#58CC8E' : '#1E8449',
    fall: gray ? '#71717A' : dark ? '#F57C72' : '#C0392B',
  };
  const up = swap ? c.fall : c.rise;
  const down = swap ? c.rise : c.fall;
  return (
    <svg viewBox="0 0 160 100" className="w-full rounded-md" aria-hidden="true">
      <rect width="160" height="100" fill={c.canvas} />
      <rect width="160" height="14" fill={c.header} />
      <rect x="6" y="5" width="18" height="4" rx="1" fill={c.accent} />
      {[40, 56, 72].map((x) => <rect key={x} x={x} y="6" width="12" height="2.5" rx="1" fill="#ffffff" opacity="0.6" />)}
      <rect x="6" y="20" width="96" height="40" rx="3" fill={c.surface} stroke={c.line} />
      <polyline points="12,50 26,42 40,46 54,34 68,38 82,28 96,32" fill="none" stroke={c.accent} strokeWidth="2" />
      <rect x="108" y="20" width="46" height="40" rx="3" fill={c.surface} stroke={c.line} />
      {[28, 36, 44, 52].map((y, i) => (
        <rect key={y} x="114" y={y} width={i % 2 ? 22 : 30} height="3" rx="1" fill={i < 2 ? up : down} />
      ))}
      <rect x="6" y="66" width="46" height="28" rx="3" fill={c.surface} stroke={c.line} />
      <rect x="57" y="66" width="46" height="28" rx="3" fill={c.surface} stroke={c.line} />
      <rect x="108" y="66" width="46" height="28" rx="3" fill={c.surface} stroke={c.line} />
      {[12, 63, 114].map((x, i) => (
        <g key={x}>
          <rect x={x} y="80" width="6" height="9" fill={up} opacity={0.9} />
          <rect x={x + 9} y={75 + i * 2} width="6" height={14 - i * 2} fill={down} />
          <rect x={x + 18} y="72" width="6" height="17" fill={c.accent} />
        </g>
      ))}
    </svg>
  );
}

function ThemeSection() {
  const { mode, palette, swapUpDown, setMode, setPalette, setSwapUpDown } = useTheme();
  const notify = useToast();
  const dark = mode === 'dark';
  const options: { id: PaletteName | 'soon'; name: string; description: string }[] = [
    { id: 'default', name: 'Default', description: 'TILT.ai blue and cyan.' },
    { id: 'grayscale', name: 'Grayscale', description: 'No colour; contrast only.' },
    { id: 'soon', name: 'More themes', description: 'Coming soon.' },
  ];
  return (
    <Section id="theme" title="Theme" description="Choose how TILT.ai looks on this device. Saved in this browser.">
      <div className="flex items-center justify-between gap-4 py-2">
        <div>
          <p className="font-medium" id="mode-label">Dark mode</p>
          <p className="text-sm text-muted">Dark grey backgrounds, easier on the eyes at night.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={dark}
          aria-labelledby="mode-label"
          onClick={() => setMode(dark ? 'light' : 'dark')}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition hover:ring-2 hover:ring-accent/40 ${dark ? 'bg-accent' : 'bg-line'}`}
        >
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface shadow transition-transform ${dark ? 'translate-x-7' : 'translate-x-1'}`}>
            {dark ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
          </span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 py-2 mt-2 border-t pt-4">
        <div>
          <p className="font-medium" id="swap-label">Swap red and green</p>
          <p className="text-sm text-muted" id="swap-desc">
            Show rises in <span className="font-semibold text-positive">this colour</span> and falls in{' '}
            <span className="font-semibold text-negative">this colour</span>. Turn on if you&apos;re used to red meaning a rise, as in many East Asian markets.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={swapUpDown}
          aria-labelledby="swap-label"
          aria-describedby="swap-desc"
          onClick={() => setSwapUpDown(!swapUpDown)}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition hover:ring-2 hover:ring-accent/40 ${swapUpDown ? 'bg-accent' : 'bg-line'}`}
        >
          <span className={`inline-block h-6 w-6 rounded-full bg-surface shadow transition-transform ${swapUpDown ? 'translate-x-7' : 'translate-x-1'}`} />
        </button>
      </div>

      <fieldset className="mt-6">
        <legend className="font-medium">Colour theme</legend>
        <div className="mt-3 grid sm:grid-cols-3 gap-4">
          {options.map((o) => {
            const soon = o.id === 'soon';
            const selected = o.id === palette;
            return (
              <label
                key={o.id}
                className={`relative rounded-xl border-2 p-3 transition-colors ${soon ? 'opacity-60 cursor-not-allowed border-dashed' : 'cursor-pointer hover:border-accent/60'} ${selected ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}
                onClick={soon ? () => notify('More themes are on the way.') : undefined}
              >
                <input
                  type="radio"
                  name="palette"
                  value={o.id}
                  checked={selected}
                  disabled={soon}
                  onChange={() => !soon && setPalette(o.id as PaletteName)}
                  className="sr-only"
                />
                {soon ? (
                  <div className="aspect-[16/10] rounded-md bg-surface-2 flex items-center justify-center text-muted text-sm">Coming soon</div>
                ) : (
                  <ThemePreview palette={o.id as PaletteName} dark={dark} swap={swapUpDown} />
                )}
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-semibold text-sm">{o.name}</span>
                  {selected && <Check size={16} className="text-accent-fg" aria-hidden="true" />}
                </div>
                <p className="text-xs text-muted">{o.description}</p>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Section>
  );
}

/* ---------------- Notifications ---------------- */

const NOTIFICATION_GROUPS = [
  {
    title: 'Market alerts',
    items: [
      ['price-move', 'Big price moves', 'A coin you follow moves more than 10% in a day.'],
      ['sentiment-shift', 'Sentiment shifts', 'Market mood changes band, for example from Neutral to Fear.'],
      ['new-coins', 'Coins joining or leaving the top 50', ''],
      ['model-signal', 'Model signal changes', 'A research model flips its view on a coin you follow.'],
    ],
  },
  {
    title: 'News',
    items: [
      ['breaking', 'Breaking stories about coins you follow', ''],
      ['daily-digest', 'Daily news digest', 'The day’s top headlines and their sentiment.'],
      ['weekly-summary', 'Weekly market summary', 'Written by TILT-ee every Monday.'],
    ],
  },
  {
    title: 'Account and product',
    items: [
      ['security', 'Security alerts', 'New sign-ins and password changes.'],
      ['product', 'New features and updates', ''],
      ['tips', 'Tips for getting more from TILT.ai', ''],
    ],
  },
] as const;

type Channel = 'app' | 'email';
const DEFAULT_ON = new Set(['app:price-move', 'app:sentiment-shift', 'app:breaking', 'app:security', 'email:security', 'email:weekly-summary']);

function NotificationsSection() {
  const [on, setOn] = useState<Set<string>>(() => new Set(DEFAULT_ON));
  const notify = useToast();
  const toggle = (key: string, value: boolean) => setOn((s) => { const n = new Set(s); if (value) n.add(key); else n.delete(key); return n; });

  return (
    <Section id="notifications" title="Notifications" description="Choose what we tell you about and where. (Placeholders: nothing is sent in this prototype.)">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-2 font-medium">Notification</th>
              <th scope="col" className="py-2 w-20 text-center font-medium">In app</th>
              <th scope="col" className="py-2 w-20 text-center font-medium">Email</th>
            </tr>
          </thead>
          {NOTIFICATION_GROUPS.map((g) => (
            <tbody key={g.title}>
              <tr><th scope="rowgroup" colSpan={3} className="pt-6 pb-2 text-left font-semibold text-fg">{g.title}</th></tr>
              {g.items.map(([id, label, description]) => (
                <tr key={id} className="border-t">
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span id={`n-${id}`} className="block">{label}</span>
                    {description && <span className="block text-xs text-muted">{description}</span>}
                  </th>
                  {(['app', 'email'] as Channel[]).map((ch) => {
                    const key = `${ch}:${id}`;
                    return (
                      <td key={ch} className="py-3 text-center">
                        <input
                          type="checkbox"
                          checked={on.has(key)}
                          onChange={(e) => toggle(key, e.target.checked)}
                          aria-label={`${label}: ${ch === 'app' ? 'in app' : 'email'}`}
                          className="h-4 w-4 accent-[rgb(var(--c-accent-fg))]"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <div className="mt-6 border-t pt-6 space-y-3">
        <Checkbox checked={on.has('quiet')} onChange={(v) => toggle('quiet', v)} label="Quiet hours" description="Hold in-app alerts from 10 pm to 7 am." />
        <Checkbox checked={on.has('pause')} onChange={(v) => toggle('pause', v)} label="Pause all email" description="Security alerts are still sent." />
      </div>
      <div className="mt-6 flex justify-end">
        <button type="button" onClick={() => notify('Saving notification settings is a placeholder in this prototype.')} className="bg-accent text-on-accent font-semibold px-4 py-2 rounded-lg hover:opacity-90">
          Save preferences
        </button>
      </div>
    </Section>
  );
}

/* ---------------- Page ---------------- */

const SECTION_IDS = SECTIONS.map((s) => s.id);

export default function SettingsPage() {
  const [active, setActive] = useActiveSection(SECTION_IDS);
  const jump = (id: string) => {
    setActive(id);
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 md:py-12">
      <h1 className="text-3xl font-extrabold">Settings</h1>
      <div className="mt-8 flex flex-col md:flex-row gap-8">
        <nav aria-label="Settings sections" className="md:w-56 shrink-0 md:sticky md:top-24 self-start w-full">
          <ul className="flex md:flex-col gap-1 overflow-x-auto">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={(e) => { e.preventDefault(); jump(id); }}
                  aria-current={active === id ? 'true' : undefined}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${active === id ? 'bg-accent/15 text-accent-fg' : 'text-muted hover:bg-surface-2 hover:text-fg'}`}
                >
                  <Icon size={16} aria-hidden="true" /> {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex-1 min-w-0 space-y-8 [&_h2]:outline-none" >
          <AccountSection />
          <ThemeSection />
          <NotificationsSection />
        </div>
      </div>
    </div>
  );
}
