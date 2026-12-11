import type { PreviewKind } from './types';

/** Simple drawing of a widget's shape for the Add widget window (no data needed). */
export default function WidgetPreview({ kind }: { kind: PreviewKind }) {
  const a = 'rgb(var(--c-accent-fg))';
  const p = 'rgb(var(--c-positive))';
  const n = 'rgb(var(--c-negative))';
  const l = 'rgb(var(--c-line))';
  const m = 'rgb(var(--c-muted))';
  const body = (() => {
    switch (kind) {
      case 'line': return <polyline points="6,44 22,36 38,40 54,24 70,30 86,16 102,20 114,10" fill="none" stroke={a} strokeWidth="2.5" />;
      case 'multiline': return (<>
        <polyline points="6,40 26,34 46,36 66,24 86,28 114,14" fill="none" stroke={a} strokeWidth="2" />
        <polyline points="6,44 26,40 46,42 66,36 86,38 114,30" fill="none" stroke={m} strokeWidth="2" strokeDasharray="4 3" />
      </>);
      case 'bar': case 'histogram': return [10, 18, 28, 22, 36, 30, 40, 24, 16, 26].map((h, i) => <rect key={i} x={6 + i * 11} y={50 - h} width="8" height={h} rx="1" fill={kind === 'bar' ? a : i % 2 ? a : m} opacity={kind === 'histogram' ? 0.7 : 1} />);
      case 'hbar': return [30, 52, 18, 70, 44].map((w, i) => <rect key={i} x={i % 2 ? 60 : 60 - w / 2} y={6 + i * 9} width={w / 2} height="6" rx="1" fill={i % 2 ? p : n} />);
      case 'table': return [0, 1, 2, 3, 4].map((r) => (
        <g key={r}><rect x="6" y={6 + r * 9} width="30" height="5" rx="1" fill={m} opacity="0.6" />
          <rect x="70" y={6 + r * 9} width="18" height="5" rx="1" fill={r % 2 ? n : p} /><rect x="94" y={6 + r * 9} width="20" height="5" rx="1" fill={l} /></g>));
      case 'gauge': return (<>
        <path d="M24 46 A36 36 0 0 1 96 46" fill="none" stroke={l} strokeWidth="9" />
        <path d="M24 46 A36 36 0 0 1 72 13" fill="none" stroke={p} strokeWidth="9" />
        <line x1="60" y1="46" x2="76" y2="22" stroke={m} strokeWidth="2.5" />
      </>);
      case 'donut': return (<>
        <circle cx="60" cy="28" r="18" fill="none" stroke={l} strokeWidth="9" />
        <circle cx="60" cy="28" r="18" fill="none" stroke={p} strokeWidth="9" strokeDasharray="40 200" transform="rotate(-90 60 28)" />
        <circle cx="60" cy="28" r="18" fill="none" stroke={n} strokeWidth="9" strokeDasharray="60 200" strokeDashoffset="-40" transform="rotate(-90 60 28)" />
      </>);
      case 'list': return [0, 1, 2, 3].map((r) => (
        <g key={r}><rect x="6" y={4 + r * 12} width="16" height="9" rx="1.5" fill={l} />
          <rect x="28" y={5 + r * 12} width={80 - r * 8} height="4" rx="1" fill={m} opacity="0.7" /><rect x="28" y={11 + r * 12} width="24" height="2.5" rx="1" fill={r % 2 ? n : p} /></g>));
      case 'heatmap': return [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4, 5].map((c) => (
        <rect key={`${r}${c}`} x={10 + c * 17} y={4 + r * 12} width="15" height="10" rx="1.5" fill={(r + c) % 3 === 0 ? n : (r * c) % 2 ? p : l} opacity={0.4 + ((r + c) % 3) * 0.25} />)));
      case 'radar': return (<>
        <polygon points="60,4 92,20 86,48 34,48 28,20" fill="none" stroke={l} />
        <polygon points="60,14 82,22 76,42 44,40 38,24" fill={a} opacity="0.25" stroke={a} />
      </>);
      case 'text': return [0, 1, 2, 3, 4].map((r) => <rect key={r} x="6" y={6 + r * 9} width={r === 0 ? 70 : r === 4 ? 60 : 108} height={r === 0 ? 6 : 4} rx="1" fill={m} opacity={r === 0 ? 0.9 : 0.5} />);
      default: return null;
    }
  })();
  return <svg viewBox="0 0 120 54" className="w-full h-full" aria-hidden="true">{body}</svg>;
}
