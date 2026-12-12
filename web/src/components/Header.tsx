import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Lock, LogOut, Menu, Search, Settings, User, X } from 'lucide-react';
import { useAuth } from '../app/auth';
import { useTheme } from '../app/theme';
import DataFreshness from './DataFreshness';
import ThemeToggle from './ThemeToggle';
import GlobalSearch from './GlobalSearch';
import Modal from './ui/Modal';

const LOGO_LIGHT = 'https://res.cloudinary.com/dg6nuqapw/image/upload/v1754529036/tilt.ai_logo_transparent_jodeqx.png';
const LOGO_ON_DARK = 'https://res.cloudinary.com/dg6nuqapw/image/upload/v1754459555/tilt.ai_logo_copy_milji0.png';

/** Every page is always listed. Members-only pages show a lock when logged out. */
export const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard', membersOnly: false },
  { to: '/prices', label: 'Prices', membersOnly: true },
  { to: '/strategies', label: 'Strategies', membersOnly: true },
  { to: '/news', label: 'News', membersOnly: false },
  { to: '/about', label: 'About', membersOnly: false },
  { to: '/contact', label: 'Contact Us', membersOnly: false },
] as const;

type NavItem = (typeof NAV_LINKS)[number];

/** One header for every page: white when logged out, dark brand blue when logged in. */
export default function Header() {
  const { isLoggedIn, user, logout } = useAuth();
  const { mode } = useTheme();
  const navigate = useNavigate();
  const [locked, setLocked] = useState<NavItem | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setProfileOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [profileOpen]);

  const close = () => { setMenuOpen(false); setProfileOpen(false); };
  const handleLogout = () => { close(); logout(); navigate('/dashboard'); };

  const onDark = isLoggedIn;
  const logo = onDark || mode === 'dark' ? LOGO_ON_DARK : LOGO_LIGHT;
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `transition-colors ${isActive
      ? (onDark ? 'text-accent' : 'text-accent-fg')
      : (onDark ? 'text-white/80 hover:text-white' : 'text-fg hover:text-accent-fg')}`;
  /** A nav entry: a normal link, or (logged out, members-only) a locked button that explains. */
  const navItem = (l: NavItem, mobile: boolean) => {
    if (l.membersOnly && !isLoggedIn) {
      return (
        <button key={l.to} type="button" onClick={() => { close(); setLocked(l); }}
          aria-label={`${l.label} (log in to access)`}
          className={`inline-flex items-center gap-1.5 ${mobile ? 'w-full py-2 px-3 rounded text-left hover:bg-surface-2' : 'text-muted hover:text-fg transition-colors'}`}>
          {l.label}<Lock size={14} aria-hidden="true" />
        </button>
      );
    }
    return <NavLink key={l.to} to={l.to} className={mobile ? mobileLinkClass : linkClass} onClick={close}>{l.label}</NavLink>;
  };
  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `block py-2 px-3 rounded ${isActive
      ? (onDark ? 'bg-white/10 text-accent' : 'bg-accent/10 text-accent-fg')
      : (onDark ? 'hover:bg-white/10' : 'hover:bg-surface-2')}`;

  return (
    <header
      className={`sticky top-0 z-40 ${onDark ? 'bg-brand text-white shadow-md' : 'bg-surface/85 backdrop-blur-md shadow-sm'}`}
    >
      <nav className="container mx-auto px-6 py-3 flex items-center justify-between gap-4" aria-label="Main">
        <Link to="/" onClick={close} className="shrink-0" aria-label="TILT.ai home">
          <img src={logo} alt="TILT.ai" className="h-8" />
        </Link>

        <div className="hidden lg:flex items-center gap-5 font-medium whitespace-nowrap">
          {NAV_LINKS.map((l) => navItem(l, false))}
        </div>

        <div className="hidden lg:flex items-center gap-3 min-w-0">
          <div className="hidden xl:block w-56 2xl:w-72"><GlobalSearch onDark={onDark} /></div>
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            className={`xl:hidden p-2 rounded-full ${onDark ? 'text-white/80 hover:bg-white/10' : 'hover:bg-surface-2'}`}
            aria-expanded={searchOpen}
            aria-controls="header-search"
            aria-label={searchOpen ? 'Close search' : 'Search'}
          >
            <Search size={18} aria-hidden="true" />
          </button>
          <span className="hidden 2xl:inline-flex"><DataFreshness onDark={onDark} /></span>
          <ThemeToggle onDark={onDark} />
          {isLoggedIn ? (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="w-10 h-10 rounded-full bg-brand-2 flex items-center justify-center hover:ring-2 hover:ring-white/30"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Account menu"
              >
                <User size={20} aria-hidden="true" />
              </button>
              {profileOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-56 bg-surface text-fg rounded-md shadow-lg py-1 border">
                  <p className="px-4 py-2 text-xs text-muted truncate">Signed in as {user?.email}</p>
                  <Link role="menuitem" to="/settings" onClick={close} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-surface-2">
                    <Settings size={16} aria-hidden="true" /> Settings
                  </Link>
                  <button role="menuitem" type="button" onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm hover:bg-surface-2">
                    <LogOut size={16} aria-hidden="true" /> Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="font-semibold text-fg hover:text-accent-fg transition-colors">Login</Link>
              <Link to="/register" className="bg-accent text-on-accent font-bold py-2 px-4 rounded-lg hover:opacity-90 transition-opacity">
                Register
              </Link>
            </>
          )}
        </div>

        <div className="lg:hidden flex items-center gap-1">
          <ThemeToggle onDark={onDark} />
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="p-2"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {searchOpen && (
        <div id="header-search" className="hidden lg:block xl:hidden container mx-auto px-6 pb-3">
          <GlobalSearch onDark={onDark} onNavigate={() => setSearchOpen(false)} />
        </div>
      )}

      {menuOpen && (
        <div id="mobile-menu" className="lg:hidden px-4 pb-4 space-y-1">
          <div className="pb-2"><GlobalSearch onDark={onDark} onNavigate={close} /></div>
          {NAV_LINKS.map((l) => navItem(l, true))}
          <div className="px-3 py-2"><DataFreshness onDark={onDark} /></div>
          <div className={`border-t pt-3 mt-2 space-y-2 ${onDark ? 'border-white/20' : ''}`}>
            {isLoggedIn ? (
              <>
                <Link to="/settings" onClick={close} className="flex items-center gap-2 py-2 px-3 rounded hover:bg-white/10">
                  <Settings size={16} aria-hidden="true" /> Settings
                </Link>
                <button type="button" onClick={handleLogout} className="w-full flex items-center gap-2 py-2 px-3 rounded hover:bg-white/10">
                  <LogOut size={16} aria-hidden="true" /> Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={close} className="block text-center bg-surface-2 font-bold py-2 rounded-lg">Login</Link>
                <Link to="/register" onClick={close} className="block text-center bg-accent text-on-accent font-bold py-2 rounded-lg">Register</Link>
              </>
            )}
          </div>
        </div>
      )}

      <Modal open={locked !== null} onClose={() => setLocked(null)} title={`Log in to access ${locked?.label ?? ''}`} size="max-w-sm">
        <p className="text-sm text-muted">
          {locked?.label} is for members. Log in or create a free account to see it.
        </p>
        <div className="mt-5 flex gap-3">
          <Link to={`/login?next=${encodeURIComponent(locked?.to ?? '/dashboard')}`} onClick={() => setLocked(null)} data-autofocus
            className="flex-1 text-center bg-accent text-on-accent font-bold py-2 rounded-lg hover:opacity-90 transition-opacity">Log in</Link>
          <Link to="/register" onClick={() => setLocked(null)}
            className="flex-1 text-center border font-semibold py-2 rounded-lg hover:bg-surface-2 hover:border-accent/60 transition">Register</Link>
        </div>
      </Modal>
    </header>
  );
}
