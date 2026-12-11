import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../app/theme';

export default function ThemeToggle({ onDark = false }: { onDark?: boolean }) {
  const { mode, toggleMode } = useTheme();
  const dark = mode === 'dark';
  return (
    <button
      type="button"
      onClick={toggleMode}
      className={`p-2 rounded-full transition-colors ${onDark ? 'text-white/80 hover:text-white hover:bg-white/10' : 'text-fg hover:bg-surface-2'}`}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
