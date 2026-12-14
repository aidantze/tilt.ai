import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Clock, Database, LineChart, Newspaper, ShieldAlert } from 'lucide-react';
import TiltBird from '../components/TiltBird';
import { useAuth } from '../app/auth';

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="bg-surface rounded-xl border shadow-sm p-6">
      <div className="flex items-center gap-3">
        <span className="h-10 w-10 rounded-lg bg-accent/15 text-accent-fg flex items-center justify-center">{icon}</span>
        <h3 className="font-bold text-lg">{title}</h3>
      </div>
      <div className="mt-3 text-sm text-muted leading-relaxed space-y-2">{children}</div>
    </div>
  );
}

export default function AboutPage() {
  const { isLoggedIn } = useAuth();
  return (
    <div className="container mx-auto px-6 py-12 max-w-5xl">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold text-accent-fg uppercase tracking-wide">About</p>
        <h1 className="mt-2 text-4xl font-extrabold">Crypto market research, made readable</h1>
        <p className="mt-4 text-lg text-muted">
          TILT.ai brings price data, news sentiment and simple research models together in one dashboard.
          It aims to show what the market is doing and why, in plain language, and it updates itself
          through the day.
        </p>
      </header>

      <section className="mt-12" aria-labelledby="what-heading">
        <h2 id="what-heading" className="text-2xl font-bold">What&apos;s inside</h2>
        <div className="mt-6 grid md:grid-cols-2 gap-6">
          <Card icon={<LineChart size={20} aria-hidden="true" />} title="Market data">
            <p>Daily OHLCV (open, high, low, close, volume) history and live prices for the 50 largest eligible coins by market cap. From this TILT.ai calculates returns, rolling volatility, Sharpe ratios and drawdowns.</p>
          </Card>
          <Card icon={<Newspaper size={20} aria-hidden="true" />} title="News sentiment">
            <p>Crypto headlines are collected every hour and tagged with the coins they mention. Each one gets a score from −1 (very negative) to +1 (very positive) from two models: VADER with a crypto word list, and a transformer model trained on financial news. Daily averages become a fear and greed reading.</p>
          </Card>
          <Card icon={<Brain size={20} aria-hidden="true" />} title="Research models">
            <p>Three models (linear regression, ridge regression and gradient boosting) try to predict each coin&apos;s next-day return from recent prices and sentiment. They are tested walk-forward, so every prediction only uses data from before that day, and compared with simply holding an equal-weight basket.</p>
            <p>The results are shown honestly, including when the models do no better than chance.</p>
          </Card>
          <Card icon={<TiltBird size={20} />} title="TILT-ee">
            <p>An AI assistant that answers questions about the market and summarises any dashboard widget. It explains; it never recommends trades. Like all AI it can make mistakes, so check anything important.</p>
          </Card>
        </div>
      </section>

      <section className="mt-12 grid md:grid-cols-2 gap-6" aria-label="Data and freshness">
        <Card icon={<Clock size={20} aria-hidden="true" />} title="How fresh is it?">
          <p>Prices, news and sentiment refresh every hour. Daily candles, the coin list and the models update shortly after midnight UTC. The header shows when the data last changed and warns you if an update is late.</p>
        </Card>
        <Card icon={<Database size={20} aria-hidden="true" />} title="Where the data comes from">
          <p>Prices from <a className="text-accent-fg underline" href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">CoinGecko</a> and Kraken. Headlines via <a className="text-accent-fg underline" href="https://gnews.io" target="_blank" rel="noopener noreferrer">GNews</a>. Articles belong to their publishers. TILT.ai shows headlines and short descriptions and links to the full story.</p>
        </Card>
      </section>

      <section className="mt-12 rounded-xl border-2 border-neutral-fill/60 bg-neutral-fill/10 p-6" aria-labelledby="limits-heading">
        <h2 id="limits-heading" className="flex items-center gap-2 text-lg font-bold">
          <ShieldAlert size={20} aria-hidden="true" /> Please read
        </h2>
        <ul className="mt-3 text-sm space-y-1.5 list-disc pl-5">
          <li>TILT.ai displays information only. It offers no trading, wallets or payments.</li>
          <li>Nothing here is financial or investment advice. Past results and model predictions don’t predict future returns.</li>
          <li>This site is a prototype. Accounts, logins and settings are for demonstration and nothing you enter is stored.</li>
        </ul>
      </section>

      <div className="mt-12 text-center">
        {isLoggedIn
          ? <Link to="/dashboard" className="inline-flex bg-accent text-on-accent font-bold py-3 px-7 rounded-lg hover:opacity-90">Explore the dashboard</Link>
          : <Link to="/register" className="inline-flex bg-accent text-on-accent font-bold py-3 px-7 rounded-lg hover:opacity-90">Create a free account</Link>}
      </div>
    </div>
  );
}
