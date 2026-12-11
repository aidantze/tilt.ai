import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Mode = 'light' | 'dark';
export type Palette = 'default' | 'grayscale';
interface ThemeState {
  mode: Mode;
  palette: Palette;
  setMode: (m: Mode) => void;
  setPalette: (p: Palette) => void;
  toggleMode: () => void;
}

export const THEME_KEY = 'tilt-theme';
const ThemeContext = createContext<ThemeState | null>(null);

function readTheme(): { mode: Mode; palette: Palette } {
  try {
    const t = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    // Dark unless the visitor has chosen light.
    return { mode: t.mode === 'light' ? 'light' : 'dark', palette: t.palette === 'grayscale' ? 'grayscale' : 'default' };
  } catch {
    return { mode: 'dark', palette: 'default' };
  }
}

/** Applies the theme to <html>. index.html runs the same logic before first paint. */
export function applyTheme(mode: Mode, palette: Palette) {
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  if (palette === 'default') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', palette);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [{ mode, palette }, setTheme] = useState(readTheme);
  useEffect(() => {
    applyTheme(mode, palette);
    localStorage.setItem(THEME_KEY, JSON.stringify({ mode, palette }));
  }, [mode, palette]);
  const setMode = useCallback((m: Mode) => setTheme((t) => ({ ...t, mode: m })), []);
  const setPalette = useCallback((p: Palette) => setTheme((t) => ({ ...t, palette: p })), []);
  const toggleMode = useCallback(() => setTheme((t) => ({ ...t, mode: t.mode === 'dark' ? 'light' : 'dark' })), []);
  const value = useMemo(() => ({ mode, palette, setMode, setPalette, toggleMode }), [mode, palette, setMode, setPalette, toggleMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
