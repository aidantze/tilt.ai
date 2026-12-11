import { useState } from 'react';
import { Info, X } from 'lucide-react';

const KEY = 'tilt-banner-dismissed';

export default function PrototypeBanner() {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === '1');
  if (hidden) return null;
  return (
    <div role="region" aria-label="Prototype notice" className="bg-neutral-fill/90 text-[#1f1a00] text-sm">
      <div className="container mx-auto px-6 py-2 flex items-center gap-3">
        <Info size={16} aria-hidden="true" className="shrink-0" />
        <p className="flex-1">
          This website is a prototype for demonstration. Accounts, logins and settings are not real, and
          nothing here is investment advice.
        </p>
        <button
          type="button"
          onClick={() => { sessionStorage.setItem(KEY, '1'); setHidden(true); }}
          className="p-1 rounded hover:bg-black/10"
          aria-label="Close prototype notice"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
