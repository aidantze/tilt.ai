import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, BarChart3, CandlestickChart, Database, LayoutGrid, LineChart, Newspaper, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useCoin, useCoinsIndex, useMarket, useNewsLatest, useStrategies, useSummary } from '../api';
import { STRATEGY_NAMES, useStrategyColors, type StrategyId } from '../widgets/library/shared';
import { num, pct, pctPlain, sentimentTone, signed, toneClass } from '../lib/format';
import { rangeIndex } from './prices/ranges';
import { dedupeArticles } from '../lib/news';
import TiltBird from '../components/TiltBird';
import { useAuth } from '../app/auth';
import HeroBackdrop from '../components/HeroBackdrop';

function LivePulse() {
  const { data } = useMarket();
  if (!data) return <div className="skeleton h-6 w-72 mx-auto opacity-40" aria-hidden="true" />;
  const s = data.sentiment;
  return (
    <p className="inline-flex flex-wrap justify-center items-center gap-x-3 gap-y-1 text-sm bg-white/10 backdrop-blur px-4 py-2 rounded-full">
      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-positive animate-pulse" aria-hidden="true" /> Live</span>
      <span>News mood: <strong>{s.label}</strong></span>
      <span aria-hidden="true">·</span>
      <span>{data.breadth.up_24h} of {data.breadth.total} coins up today</span>
    </p>
  );
}

function FeatureSection({ eyebrow, title, icon, children, points, visual, flip = false }: {
  eyebrow: string; title: string; icon: ReactNode; children: ReactNode; points: string[]; visual: ReactNode; flip?: boolean;
}) {
  return (
    <section className="py-16 md:py-20">
      <div className={`container mx-auto px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center ${flip ? 'md:[&>*:first-child]:order-2' : ''}`}>
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-accent-fg uppercase tracking-wide">{icon}{eyebrow}</p>
          <h2 className="mt-2 text-3xl font-extrabold">{title}</h2>
          <p className="mt-4 text-muted leading-relaxed">{children}</p>
          <ul className="mt-6 space-y-2">
            {points.map((p) => (
              <li key={p} className="flex gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />{p}</li>
            ))}
          </ul>
        </div>
        <div aria-hidden="true">{visual}</div>
      </div>
    </section>
  );
}

/* Feature previews drawn with CSS from the live data (no images to load). */
const CANDLE_DAYS = 14;

function CandlesVisual() {
  const { data: btc } = useCoin('BTC');
  const { data: index } = useCoinsIndex();
  const view = useMemo(() => {
    if (!btc) return null;
    const o = btc.ohlcv;
    const m = rangeIndex(o.date, '1M');
    const monthClose = o.close.slice(m).filter((x): x is number => x != null);
    const change = monthClose.length > 1 ? monthClose[monthClose.length - 1] / monthClose[0] - 1 : null;
    let peak = -Infinity; let mdd = 0;
    for (const c of monthClose) { peak = Math.max(peak, c); mdd = Math.min(mdd, c / peak - 1); }
    const start = Math.max(0, o.date.length - CANDLE_DAYS);
    const rows = o.date.slice(start).map((_, k) => {
      const i = start + k;
      const c = o.close[i];
      const op = o.open[i] ?? (i > 0 ? o.close[i - 1] : c);
      if (c == null || op == null) return null;
      return { o: op, c, h: o.high[i] ?? Math.max(op, c), l: o.low[i] ?? Math.min(op, c) };
    }).filter((r): r is { o: number; c: number; h: number; l: number } => r !== null);
    const lo = Math.min(...rows.map((r) => r.l));
    const hi = Math.max(...rows.map((r) => r.h));
    const y = (x: number) => (hi > lo ? ((x - lo) / (hi - lo)) * 90 + 5 : 50);
    return { change, mdd: monthClose.length ? mdd : null, candles: rows.map((r) => ({ o: y(r.o), c: y(r.c), l: y(r.l), h: y(r.h) })) };
  }, [btc]);
  const coin = index?.coins.find((c) => c.symbol === 'BTC');
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-6">
      <div className="flex justify-between text-sm">
        <span className="font-semibold">BTC · last {CANDLE_DAYS} days</span>
        {view ? <span className={`font-semibold ${toneClass(view.change)}`}>{pct(view.change)} <span className="text-muted font-normal">1M</span></span>
          : <span className="skeleton h-4 w-16" />}
      </div>
      <div className="mt-4 h-48 flex items-end justify-between gap-1.5">
        {view ? view.candles.map(({ o, c, l, h }, i) => {
          const up = c >= o;
          return (
            <div key={i} className="relative flex-1 h-full">
              <div className={`absolute left-1/2 w-px -translate-x-1/2 ${up ? 'bg-positive' : 'bg-negative'}`} style={{ bottom: `${l}%`, height: `${Math.max(1, h - l)}%` }} />
              <div className={`absolute inset-x-0.5 rounded-sm ${up ? 'bg-positive' : 'bg-negative'}`} style={{ bottom: `${Math.min(o, c)}%`, height: `${Math.max(2, Math.abs(c - o))}%` }} />
            </div>
          );
        }) : <div className="skeleton h-full w-full rounded-lg" />}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
        {([
          ['Volatility (14 d)', pctPlain(coin?.volatility_14), ''],
          ['7-day change', pct(coin?.return_7d), toneClass(coin?.return_7d)],
          ['Max drawdown (1M)', pctPlain(view?.mdd), view?.mdd ? 'text-negative' : ''],
        ] as const).map(([k, v, tone]) => (
          <div key={k} className="bg-surface-2 rounded-lg py-2"><p className="text-muted">{k}</p><p className={`font-bold text-sm ${tone}`}>{v}</p></div>
        ))}
      </div>
    </div>
  );
}

function NewsVisual() {
  const { data: market } = useMarket();
  const { data: news } = useNewsLatest();
  const s = market?.sentiment;
  const items = dedupeArticles(news?.articles ?? []).slice(0, 3);
  const marker = s?.latest != null ? Math.min(98, Math.max(2, ((s.latest + 1) / 2) * 100)) : 50;
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-6 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Market mood</span>
        {s ? <span className={`text-sm font-bold ${sentimentTone(s.label)}`}>{s.label} · {num(s.latest)}</span> : <span className="skeleton h-4 w-20" />}
      </div>
      <div className="h-2 rounded-full bg-gradient-to-r from-negative via-neutral-fill to-positive relative">
        <span className="absolute -top-1 h-4 w-1.5 rounded bg-fg -translate-x-1/2 transition-all" style={{ left: `${marker}%` }} />
      </div>
      {items.length ? items.map((a) => (
        <div key={a.id} className="flex items-start justify-between gap-3 border-t pt-3">
          <p className="text-sm font-medium line-clamp-2">{a.title}</p>
          <span className={`text-sm font-bold tabular-nums ${toneClass(a.sentiment.compound)}`}>{signed(a.sentiment.compound)}</span>
        </div>
      )) : [0, 1, 2].map((i) => <div key={i} className="skeleton h-10 rounded-md" />)}
    </div>
  );
}

function DashboardVisual() {
  const { data: summary } = useSummary();
  const { data: market } = useMarket();
  const s = market?.sentiment;
  const b = market?.breadth;
  const tile = 'bg-surface-2 rounded-lg p-3';
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">Your dashboard</span>
        <span className="inline-flex items-center gap-1 text-xs text-muted"><LayoutGrid size={14} aria-hidden="true" /> Drag, resize, add</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className={`${tile} col-span-3`}>
          <p className="flex items-center gap-1.5 text-xs text-muted"><Sparkles size={12} aria-hidden="true" /> AI market summary</p>
          {summary ? <p className="mt-1 text-sm font-semibold leading-snug line-clamp-2">{summary.headline}</p> : <div className="mt-2 skeleton h-4 w-3/4" />}
        </div>
        <div className={tile}>
          <p className="text-xs text-muted">Market mood</p>
          {s ? <p className={`mt-1 text-sm font-bold ${sentimentTone(s.label)}`}>{s.label}</p> : <div className="mt-2 skeleton h-4 w-12" />}
        </div>
        <div className={tile}>
          <p className="text-xs text-muted">Coins up</p>
          {b ? <p className="mt-1 text-sm font-bold">{b.up_24h} of {b.total}</p> : <div className="mt-2 skeleton h-4 w-12" />}
        </div>
        <div className={tile}>
          <p className="text-xs text-muted">Top gainer</p>
          {market?.top_gainers[0] ? <p className="mt-1 text-sm font-bold">{market.top_gainers[0].symbol} <span className={toneClass(market.top_gainers[0].return_1d)}>{pct(market.top_gainers[0].return_1d)}</span></p> : <div className="mt-2 skeleton h-4 w-12" />}
        </div>
        <div className={`${tile} col-span-2 h-16 flex items-end gap-1`}>
          {(s?.series.market ?? []).slice(-24).map((v, i) => (
            <span key={i} className={`flex-1 rounded-sm ${(v ?? 0) >= 0 ? 'bg-positive/70' : 'bg-negative/70'}`} style={{ height: `${Math.min(100, 15 + Math.abs(v ?? 0) * 300)}%` }} />
          ))}
        </div>
        <div className={`${tile} border-2 border-dashed border-line bg-transparent flex items-center justify-center text-muted`}>
          <Plus size={18} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function StrategiesVisual() {
  const { data } = useStrategies();
  const colors = useStrategyColors();
  const rows = data?.strategies ?? [];
  return (
    <div className="mt-4 bg-surface rounded-2xl shadow-lg border p-5">
      <p className="text-sm font-semibold">Strategies vs equal weight <span className="font-normal text-muted">· backtest total return</span></p>
      <div className="mt-3 space-y-2">
        {rows.length ? rows.map((r) => (
          <div key={r.id} className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors[r.id as StrategyId] }} />{STRATEGY_NAMES[r.id as StrategyId]}</span>
            <span className={`font-bold tabular-nums ${toneClass(r.metrics.total_return)}`}>{pct(r.metrics.total_return)}</span>
          </div>
        )) : [0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-5" />)}
      </div>
      <p className="mt-3 text-xs text-muted">Past performance is not a reliable indicator of future performance.</p>
    </div>
  );
}

/** Small decorative chart pictograms (shapes only, no numbers) placed around the chat preview. */
function Pictogram({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`absolute hidden sm:flex w-28 h-20 items-center justify-center bg-surface rounded-xl border shadow-md p-3 ${className}`}>
      <svg viewBox="0 0 80 48" className="w-full h-full" aria-hidden="true">{children}</svg>
    </div>
  );
}

function ChatVisual() {
  return (
    <div className="relative sm:px-16 sm:py-10">
      <Pictogram className="left-0 top-0 -rotate-6">
        <polyline points="2,40 16,30 28,34 42,18 56,22 70,8 78,12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" className="text-accent-fg" />
        <line x1="2" y1="46" x2="78" y2="46" stroke="currentColor" strokeWidth="1.5" className="text-line" />
      </Pictogram>
      <Pictogram className="right-0 top-4 rotate-3">
        {[[4, 28], [18, 18], [32, 32], [46, 10], [60, 22]].map(([x, h], i) => (
          <rect key={i} x={x} y={46 - h} width="10" height={h} rx="2" fill="currentColor" className={i === 3 ? 'text-accent' : 'text-muted/50'} />
        ))}
      </Pictogram>
      <Pictogram className="left-2 bottom-2 rotate-3">
        <path d="M10 42 A30 30 0 0 1 70 42" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" className="text-line" />
        <path d="M10 42 A30 30 0 0 1 52 16" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" className="text-positive" />
        <line x1="40" y1="42" x2="54" y2="22" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-fg" />
      </Pictogram>
      <Pictogram className="right-2 bottom-0 -rotate-3">
        {[[10, 14, 30, 8, 36, true], [26, 20, 34, 12, 40, false], [42, 10, 24, 4, 30, true], [58, 6, 18, 2, 24, true]].map(([x, o, c, h, l, up], i) => (
          <g key={i} className={up ? 'text-positive' : 'text-negative'}>
            <line x1={x as number} y1={h as number} x2={x as number} y2={(l as number) + 8} stroke="currentColor" strokeWidth="2" />
            <rect x={(x as number) - 5} y={o as number} width="10" height={(c as number) - (o as number)} rx="1.5" fill="currentColor" />
          </g>
        ))}
      </Pictogram>
      <ChatCard />
    </div>
  );
}

function ChatCard() {
  return (
    <div className="relative bg-surface rounded-2xl shadow-lg border p-5 max-w-sm mx-auto">
      <div className="flex items-center gap-2 border-b pb-3">
        <span className="h-8 w-8 rounded-full bg-accent text-on-accent flex items-center justify-center"><TiltBird size={20} /></span>
        <span className="font-semibold text-sm">TILT-ee</span>
        <span className="ml-auto text-xs text-muted">Example</span>
      </div>
      <div className="mt-4 space-y-3 text-sm">
        <p className="bg-surface-2 rounded-2xl rounded-tl-sm px-3 py-2 w-fit max-w-[85%]">Hi! I&apos;m TILT-ee. Ask me about any chart on your dashboard.</p>
        <p className="bg-accent text-on-accent rounded-2xl rounded-tr-sm px-3 py-2 w-fit max-w-[85%] ml-auto">Why did sentiment drop yesterday?</p>
        <p className="bg-surface-2 rounded-2xl rounded-tl-sm px-3 py-2 w-fit max-w-[85%]">Mostly two exchange outage stories. Prices barely moved, so the market shrugged it off.</p>
        <p className="inline-flex gap-1 bg-surface-2 rounded-2xl px-3 py-3" aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-muted animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />)}
        </p>
      </div>
    </div>
  );
}

const STEPS = [
  { icon: <Database size={22} />, title: 'Collect', text: 'Prices for the top 50 coins and the latest crypto headlines, every hour.' },
  { icon: <Activity size={22} />, title: 'Score', text: 'Each headline is scored for sentiment; returns, volatility and risk are calculated.' },
  { icon: <LineChart size={22} />, title: 'Model', text: 'Three research models are retrained daily and tested against an equal-weight baseline.' },
  { icon: <RefreshCw size={22} />, title: 'Publish', text: 'Fresh numbers reach your dashboard automatically. No refresh button needed.' },
];

export default function LandingPage() {
  const { isLoggedIn } = useAuth();
  return (
    <div>
      <section className="relative overflow-hidden">
        {/* Background drawn in code, slightly blurred (scaled up so the blurred edges stay off-screen). */}
        <HeroBackdrop className="absolute inset-0 h-full w-full scale-105 blur-[3px]" />
        <div className="absolute inset-0 bg-brand/70" aria-hidden="true" />
        <div className="relative container mx-auto px-6 py-24 md:py-32 text-center text-white">
          <LivePulse />
          <h1 className="mt-6 text-4xl sm:text-5xl md:text-6xl font-extrabold">Navigate crypto with clarity.</h1>
          <p className="mt-5 max-w-2xl mx-auto text-lg text-white/85">
            TILT.ai combines market data, news sentiment and research models in one live dashboard,
            so you can see what the market is doing and what people are saying about it.
          </p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
            {isLoggedIn ? (
              <Link to="/dashboard" className="inline-flex items-center justify-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg text-lg hover:opacity-90">
                Open the dashboard <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/register" className="inline-flex items-center justify-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg text-lg hover:opacity-90">
                Create a free account <ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
            <Link to="/about" className="inline-flex items-center justify-center py-3 px-7 rounded-lg text-lg font-semibold border border-white/40 hover:bg-white/10">
              Learn more
            </Link>
          </div>
        </div>
      </section>

      <FeatureSection
        eyebrow="Dashboard"
        icon={<LayoutGrid size={16} aria-hidden="true" />}
        title="The whole market on one page"
        points={[
          'An AI-written summary of the market, refreshed every day',
          'Sentiment, fear and greed, top movers, news, prices and strategies side by side',
          'Add, remove, resize and rearrange widgets to suit how you work',
          'Open any widget full screen, or download it as an image or data',
        ]}
        visual={<DashboardVisual />}
      >
        Your dashboard brings everything TILT.ai tracks together in one place, starting with a short AI
        summary of what the market did today. Make it yours: keep the widgets you use and drop the rest.
      </FeatureSection>

      <div className="bg-surface">
        <FeatureSection
          flip
          eyebrow="News sentiment"
          icon={<Newspaper size={16} aria-hidden="true" />}
          title="Know the mood behind the market"
          points={[
            'Two models score every headline: a rule-based one tuned for crypto terms and a finance-trained AI model',
            'A daily fear and greed reading for the market and for each coin',
            'Searchable news with each story’s score, source and the coins it mentions',
          ]}
          visual={<NewsVisual />}
        >
          Headlines move faster than prices. TILT.ai reads crypto news every hour, tags the coins it mentions
          and turns it into a sentiment score you can track over time.
        </FeatureSection>
      </div>

      <FeatureSection
        eyebrow="Prices and strategies"
        icon={<CandlestickChart size={16} aria-hidden="true" />}
        title="See how coins and models perform"
        points={[
          'Candlestick charts for the 50 largest coins, from 7 days to a year',
          'Returns, volatility, Sharpe ratio and drawdowns for every coin',
          'Three research models backtested against simply holding everything',
          'Which coins each model would hold today',
        ]}
        visual={<div><CandlesVisual /><StrategiesVisual /></div>}
      >
        Compare any coin&apos;s price history and risk, then see how TILT.ai&apos;s research models would
        have done against an equal-weight basket, tested only on days they hadn&apos;t seen.
      </FeatureSection>

      <div className="bg-surface">
        <FeatureSection
          flip
          eyebrow="AI assistant"
          icon={<Sparkles size={16} aria-hidden="true" />}
          title="Meet TILT-ee, your crypto market guide"
          points={[
            'Ask questions in plain English, from “what is a Sharpe ratio?” to “why is SOL down?”',
            'Send any dashboard widget to TILT-ee for an instant summary',
            'Explains the data; never tells you what to buy',
          ]}
          visual={<ChatVisual />}
        >
          TILT-ee is a friendly AI assistant built into the dashboard. It reads the same charts you do and
          explains them in a sentence or two. Log in to find it in the bottom corner of any page.
        </FeatureSection>
      </div>

      <section className="bg-brand text-white py-16 md:py-20" aria-labelledby="how-heading">
        <div className="container mx-auto px-6">
          <h2 id="how-heading" className="text-3xl font-extrabold text-center">How it works</h2>
          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="bg-white/5 rounded-xl p-6 border border-white/10">
                <div className="flex items-center gap-3 text-accent">
                  {s.icon}<span className="text-sm text-white/60">Step {i + 1}</span>
                </div>
                <h3 className="mt-3 font-bold text-lg">{s.title}</h3>
                <p className="mt-1 text-sm text-white/80">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-16 text-center container mx-auto px-6">
        <BarChart3 size={36} className="mx-auto text-accent-fg" aria-hidden="true" />
        <h2 className="mt-4 text-3xl font-extrabold">See today&apos;s market</h2>
        {isLoggedIn ? (
          <>
            <p className="mt-3 text-muted max-w-xl mx-auto">Your dashboard is ready with today&apos;s numbers.</p>
            <Link to="/dashboard" className="mt-7 inline-flex items-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg hover:opacity-90">
              Go to the dashboard <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </>
        ) : (
          <>
            <p className="mt-3 text-muted max-w-xl mx-auto">Create a free account to open your dashboard, Prices and Strategies, and chat with TILT-ee.</p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
              <Link to="/register" className="inline-flex items-center justify-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg hover:opacity-90">
                Create a free account <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/login" className="inline-flex items-center justify-center py-3 px-7 rounded-lg font-semibold border hover:bg-surface-2 hover:border-accent/60">
                Log in
              </Link>
            </div>
          </>
        )}
        <p className="mt-6 text-xs text-muted">TILT.ai displays information only. It offers no trading and is not investment advice.</p>
      </section>
    </div>
  );
}
