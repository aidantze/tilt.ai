import type { ReactNode } from 'react';
import { BarChart3, Newspaper, ShieldCheck } from 'lucide-react';
import TiltBird from '../../components/TiltBird';

/** Two-column frame for login, verification and register: form on the left, a short pitch on the right. */
export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="container mx-auto px-4 sm:px-6 py-10 md:py-16">
      <div className="mx-auto max-w-5xl grid md:grid-cols-2 bg-surface rounded-2xl shadow-lg overflow-hidden border">
        <div className="p-6 sm:p-10">
          <h1 className="text-2xl sm:text-3xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
        <aside className="hidden md:flex flex-col justify-center gap-6 bg-brand text-white p-10" aria-label="What you get">
          <p className="text-xl font-bold leading-snug">Crypto market data, news sentiment and research models in one dashboard.</p>
          <ul className="space-y-4 text-sm text-white/85">
            <li className="flex gap-3"><BarChart3 size={20} className="shrink-0 text-accent" aria-hidden="true" /> Daily prices and returns for the top 50 coins, updated hourly.</li>
            <li className="flex gap-3"><Newspaper size={20} className="shrink-0 text-accent" aria-hidden="true" /> Every headline scored for sentiment by two models.</li>
            <li className="flex gap-3"><TiltBird size={20} className="shrink-0 text-accent" /> TILT-ee, an AI assistant that explains the charts.</li>
            <li className="flex gap-3"><ShieldCheck size={20} className="shrink-0 text-accent" aria-hidden="true" /> Display only: no trading, no wallets, no advice.</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}

export function SocialButtons({ onPlaceholder }: { onPlaceholder: (what: string) => void }) {
  return (
    <>
      <div className="flex items-center gap-3 my-6 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> or continue with <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onPlaceholder('Google sign-in')} className="flex items-center justify-center gap-2 py-2 border rounded-lg hover:bg-surface-2 text-sm font-medium">
          <GoogleIcon /> Google
        </button>
        <button type="button" onClick={() => onPlaceholder('GitHub sign-in')} className="flex items-center justify-center gap-2 py-2 border rounded-lg hover:bg-surface-2 text-sm font-medium">
          <GitHubIcon /> GitHub
        </button>
      </div>
    </>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.7.5.5 5.7.5 12a11.5 11.5 0 0 0 7.9 10.9c.6.1.8-.3.8-.6v-2.1c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 23.5 12C23.5 5.7 18.3.5 12 .5z" />
    </svg>
  );
}
