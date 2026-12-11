import { useState } from 'react';
import { Newspaper } from 'lucide-react';

/** Article picture, or a tinted panel with the source name when there is none or it fails to load. */
export default function ArticleImage({ src, source, className = '', eager = false }: { src: string | null; source: string | null; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setFailed(true)}
        className={`object-cover bg-surface-2 ${className}`} />
    );
  }
  return (
    <div aria-hidden="true" className={`flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-accent/15 via-surface-2 to-brand/10 text-muted ${className}`}>
      <Newspaper size={22} />
      {source && <span className="px-3 text-xs font-semibold truncate max-w-full">{source}</span>}
    </div>
  );
}
