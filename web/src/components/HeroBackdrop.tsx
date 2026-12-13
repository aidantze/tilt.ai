/**
 * Decorative home-page background drawn in code (no image to license or load): a faint grid,
 * candlesticks, a glowing price line and a network of nodes. Deterministic, so it never
 * changes between renders.
 */
const W = 1600;
const H = 800;

/** Small seeded random generator (mulberry32) so the picture is the same every time. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(20251211);
const CANDLES = Array.from({ length: 48 }, (_, i) => {
  const base = 520 - i * 5 + Math.sin(i / 4) * 60;
  const open = base + (rand() - 0.5) * 50;
  const close = base + (rand() - 0.5) * 50;
  const high = Math.min(open, close) - rand() * 30;
  const low = Math.max(open, close) + rand() * 30;
  return { x: 40 + i * 32, open, close, high, low };
});
const LINE = CANDLES.map((c) => `${c.x},${(c.open + c.close) / 2 - 40}`).join(' ');
const NODES = Array.from({ length: 26 }, () => ({ x: rand() * W, y: rand() * H * 0.55, r: 2 + rand() * 4 }));
const EDGES = NODES.flatMap((a, i) => NODES.slice(i + 1)
  .filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 260)
  .map((b) => [a, b] as const));

export default function HeroBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hero-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0B1A2E" />
          <stop offset="0.6" stopColor="#123A5C" />
          <stop offset="1" stopColor="#0A2540" />
        </linearGradient>
        <linearGradient id="hero-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#00C8FF" stopOpacity="0.2" />
          <stop offset="0.5" stopColor="#00C8FF" />
          <stop offset="1" stopColor="#7CF3FF" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#hero-bg)" />
      {Array.from({ length: 17 }, (_, i) => <line key={`v${i}`} x1={i * 100} y1="0" x2={i * 100} y2={H} stroke="#5FA8D3" strokeOpacity="0.08" />)}
      {Array.from({ length: 9 }, (_, i) => <line key={`h${i}`} x1="0" y1={i * 100} x2={W} y2={i * 100} stroke="#5FA8D3" strokeOpacity="0.08" />)}
      {EDGES.map(([a, b], i) => <line key={`e${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#4FC3F7" strokeOpacity="0.18" />)}
      {NODES.map((n, i) => <circle key={`n${i}`} cx={n.x} cy={n.y} r={n.r} fill="#4FC3F7" fillOpacity="0.45" />)}
      {CANDLES.map((c, i) => {
        const up = c.close < c.open;
        const color = up ? '#58CC8E' : '#F57C72';
        return (
          <g key={`c${i}`} opacity="0.55">
            <line x1={c.x} y1={c.high} x2={c.x} y2={c.low} stroke={color} strokeWidth="2" />
            <rect x={c.x - 9} y={Math.min(c.open, c.close)} width="18" height={Math.max(3, Math.abs(c.close - c.open))} fill={color} rx="2" />
          </g>
        );
      })}
      <polyline points={LINE} fill="none" stroke="url(#hero-line)" strokeWidth="5" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}
