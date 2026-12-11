import { useEffect, useState } from 'react';
import { useMeta, formatAgo, isStale } from '../api';

/** "Data updated 2 h ago" with a warning when the pipeline hasn't published for a while. */
export default function DataFreshness({ onDark = false }: { onDark?: boolean }) {
  const { data, isPending, isError } = useMeta();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const base = `inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${onDark ? 'text-white/80' : 'text-muted'}`;
  if (isPending) return <span className={`skeleton h-4 w-28 ${onDark ? 'opacity-40' : ''}`} aria-label="Loading data status" />;
  if (isError || !data) {
    return (
      <span className={base} role="status">
        <span className="h-2 w-2 rounded-full bg-negative" aria-hidden="true" /> Data unavailable
      </span>
    );
  }
  const stale = isStale(data.generated_at, now);
  const ago = formatAgo(data.generated_at, now);
  return (
    <span
      className={base}
      role="status"
      title={`Last pipeline run: ${new Date(data.generated_at).toLocaleString()} (${data.job})`}
    >
      <span className={`h-2 w-2 rounded-full ${stale ? 'bg-neutral-fill' : 'bg-positive'}`} aria-hidden="true" />
      {stale ? `Data updated ${ago} · may be out of date` : `Data updated ${ago}`}
    </span>
  );
}
