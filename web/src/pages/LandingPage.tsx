import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, BarChart3, CandlestickChart, Database, LineChart, Newspaper, RefreshCw, Sparkles } from 'lucide-react';
import { useMarket } from '../api';
import TiltBird from '../components/TiltBird';
import { useAuth } from '../app/auth';

const HERO_IMAGE = 'https://res.cloudinary.com/dg6nuqapw/image/upload/v1754459887/The_link_between_cryptocurrency_coding_and_market_behavior_txeox0.jpg';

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

/* Decorative mock-ups drawn with CSS (no images to load). */
function CandlesVisual() {
  const candles = [[40, 62, 35, 70], [62, 55, 50, 68], [55, 72, 52, 78], [72, 66, 60, 75], [66, 80, 63, 86], [80, 74, 70, 84], [74, 90, 72, 95], [90, 84, 80, 93]];
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-6">
      <div className="flex justify-between text-sm"><span className="font-semibold">BTC · 1M</span><span className="text-positive font-semibold">+8.4%</span></div>
      <div className="mt-4 h-48 flex items-end justify-between gap-2">
        {candles.map(([o, c, l, h], i) => {
          const up = c >= o;
          return (
            <div key={i} className="relative flex-1 h-full">
              <div className={`absolute left-1/2 w-px -translate-x-1/2 ${up ? 'bg-positive' : 'bg-negative'}`} style={{ bottom: `${l}%`, height: `${h - l}%` }} />
              <div className={`absolute inset-x-1 rounded-sm ${up ? 'bg-positive' : 'bg-negative'}`} style={{ bottom: `${Math.min(o, c)}%`, height: `${Math.max(3, Math.abs(c - o))}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
        {[['Volatility', '41%'], ['Sharpe', '1.2'], ['Max drawdown', '-18%']].map(([k, v]) => (
          <div key={k} className="bg-surface-2 rounded-lg py-2"><p className="text-muted">{k}</p><p className="font-bold text-sm">{v}</p></div>
        ))}
      </div>
    </div>
  );
}

function NewsVisual() {
  const items: [string, string, string][] = [
    ['ETF inflows hit a monthly high', '+0.62', 'text-positive'],
    ['Exchange pauses withdrawals after outage', '-0.48', 'text-negative'],
    ['Network upgrade scheduled for March', '+0.08', 'text-neutral'],
  ];
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-6 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Market mood</span>
        <span className="text-sm font-bold text-positive">Greed · 0.31</span>
      </div>
      <div className="h-2 rounded-full bg-gradient-to-r from-negative via-neutral-fill to-positive relative">
        <span className="absolute -top-1 h-4 w-1.5 rounded bg-fg" style={{ left: '65%' }} />
      </div>
      {items.map(([t, s, c]) => (
        <div key={t} className="flex items-start justify-between gap-3 border-t pt-3">
          <p className="text-sm font-medium">{t}</p>
          <span className={`text-sm font-bold tabular-nums ${c}`}>{s}</span>
        </div>
      ))}
    </div>
  );
}

function ChatVisual() {
  return (
    <div className="bg-surface rounded-2xl shadow-lg border p-5 max-w-sm md:ml-auto">
      <div className="flex items-center gap-2 border-b pb-3">
        <span className="h-8 w-8 rounded-full bg-accent text-on-accent flex items-center justify-center"><TiltBird size={20} /></span>
        <span className="font-semibold text-sm">TILT-ee</span>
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
        {/* Background photo, slightly blurred (scaled up so the blurred edges stay off-screen). */}
        <div className="absolute inset-0 bg-cover bg-center scale-105 blur-[3px]" style={{ backgroundImage: `url("${HERO_IMAGE}")` }} aria-hidden="true" />
        <div className="absolute inset-0 bg-brand/80" aria-hidden="true" />
        <div className="relative container mx-auto px-6 py-24 md:py-32 text-center text-white">
          <LivePulse />
          <h1 className="mt-6 text-4xl sm:text-5xl md:text-6xl font-extrabold">Navigate crypto with clarity.</h1>
          <p className="mt-5 max-w-2xl mx-auto text-lg text-white/85">
            TILT.ai combines market data, news sentiment and research models in one live dashboard,
            so you can see what the market is doing and what people are saying about it.
          </p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/dashboard" className="inline-flex items-center justify-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg text-lg hover:opacity-90">
              Open the dashboard <ArrowRight size={18} aria-hidden="true" />
            </Link>
            {!isLoggedIn && (
              <Link to="/register" className="inline-flex items-center justify-center py-3 px-7 rounded-lg text-lg font-semibold border border-white/40 hover:bg-white/10">
                Create a free account
              </Link>
            )}
          </div>
        </div>
      </section>

      <FeatureSection
        eyebrow="Price insights"
        icon={<CandlestickChart size={16} aria-hidden="true" />}
        title="Every coin's price story, in one place"
        points={[
          'Candlestick charts with 7-day to 1-year ranges',
          'Returns, rolling volatility, Sharpe ratio and drawdowns',
          'Top gainers and losers, refreshed through the day',
        ]}
        visual={<CandlesVisual />}
      >
        Daily open, high, low, close and volume (OHLCV) data for the 50 largest coins becomes clear charts
        and risk numbers, so you can compare coins at a glance.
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
        <p className="mt-3 text-muted max-w-xl mx-auto">The dashboard is open to everyone. Log in to rearrange it, add widgets and chat with TILT-ee.</p>
        <Link to="/dashboard" className="mt-7 inline-flex items-center gap-2 bg-accent text-on-accent font-bold py-3 px-7 rounded-lg hover:opacity-90">
          Go to the dashboard <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <p className="mt-6 text-xs text-muted">TILT.ai displays information only. It offers no trading and is not investment advice.</p>
      </section>
    </div>
  );
}
