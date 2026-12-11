import { STALE_AFTER_MS } from './config';

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function formatAgo(iso: string | Date, now: Date = new Date()): string {
  const then = typeof iso === 'string' ? new Date(iso) : iso;
  const secs = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (Number.isNaN(secs)) return 'unknown';
  if (secs < 60) return 'just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function isStale(generatedAt: string, now: Date = new Date(), limitMs = STALE_AFTER_MS): boolean {
  const t = new Date(generatedAt).getTime();
  return Number.isNaN(t) || now.getTime() - t > limitMs;
}
