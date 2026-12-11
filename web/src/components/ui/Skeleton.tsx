/** Shimmer placeholders shown while data loads. */
interface Props { className?: string; label?: string }

export function Skeleton({ className = '', label }: Props) {
  return <div className={`skeleton ${className}`} aria-hidden={label ? undefined : true} aria-label={label} />;
}

export function SkeletonText({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton h-3" style={{ width: i === lines - 1 ? '60%' : '100%' }} />
      ))}
    </div>
  );
}

/** A card-shaped placeholder: title bar plus a chart-sized block. */
export function SkeletonCard({ height = 240, className = '' }: { height?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={`bg-surface rounded-lg shadow p-4 ${className}`}>
      <div className="skeleton h-4 w-1/3 mb-4" />
      <div className="skeleton w-full" style={{ height }} />
    </div>
  );
}
