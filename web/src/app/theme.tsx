import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Mode = 'light' | 'dark';
export type Palette = 'default' | 'grayscale';
interface ThemeState {
  mode: Mode;
  palette: Palette;
  /** Red for rises and green for falls, as in many East Asian markets. */
  swapUpDown: boolean;
  setMode: (m: Mode) => void;
  setPalette: (p: Palette) => void;
  setSwapUpDown: (on: boolean) => void;
  toggleMode: () => void;
}

export const THEME_KEY = 'tilt-theme';
const ThemeContext = createContext<ThemeState | null>(null);

type Stored = { mode: Mode; palette: Palette; swapUpDown: boolean };

function readTheme(): Stored {
  try {
    const t = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    // Dark unless the visitor has chosen light.
    return {
      mode: t.mode === 'light' ? 'light' : 'dark',
      palette: t.palette === 'grayscale' ? 'grayscale' : 'default',
      swapUpDown: t.swapUpDown === true,
    };
  } catch {
    return { mode: 'dark', palette: 'default', swapUpDown: false };
  }
}

/** Applies the theme to <html>. index.html runs the same logic before first paint. */
export function applyTheme(mode: Mode, palette: Palette, swapUpDown = false) {
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  if (palette === 'default') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', palette);
  if (swapUpDown) root.setAttribute('data-updown', 'swapped');
  else root.removeAttribute('data-updown');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [{ mode, palette, swapUpDown }, setTheme] = useState(readTheme);
  useEffect(() => {
    applyTheme(mode, palette, swapUpDown);
    localStorage.setItem(THEME_KEY, JSON.stringify({ mode, palette, swapUpDown }));
  }, [mode, palette, swapUpDown]);
  const setMode = useCallback((m: Mode) => setTheme((t) => ({ ...t, mode: m })), []);
  const setPalette = useCallback((p: Palette) => setTheme((t) => ({ ...t, palette: p })), []);
  const setSwapUpDown = useCallback((on: boolean) => setTheme((t) => ({ ...t, swapUpDown: on })), []);
  const toggleMode = useCallback(() => setTheme((t) => ({ ...t, mode: t.mode === 'dark' ? 'light' : 'dark' })), []);
  const value = useMemo(
    () => ({ mode, palette, swapUpDown, setMode, setPalette, setSwapUpDown, toggleMode }),
    [mode, palette, swapUpDown, setMode, setPalette, setSwapUpDown, toggleMode],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
