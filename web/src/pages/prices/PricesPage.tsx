import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Minus } from 'lucide-react';
import { useCoin, useCoinsIndex, useNewsIndex, formatAgo } from '../../api';
import ArticleCard from '../../components/news/ArticleCard';
import DataFreshness from '../../components/DataFreshness';
import { num, pct, pctPlain, sentimentTone, toneClass, usd } from '../../lib/format';
import { articlesAbout } from '../../lib/news';
import WidgetPanel from '../../widgets/WidgetPanel';
import CoinPicker from './CoinPicker';
import PriceChart from './PriceChart';

function Stat({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-surface rounded-xl border shadow-sm p-4">
      <p className="text-xs text-muted">{label}</p>
      <div className="mt-1 text-lg font-bold">{children}</div>
      {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
    </div>
  );
}

function CoinNews({ symbol }: { symbol: string }) {
  const { articles, isPending } = useNewsIndex();
  const list = useMemo(() => articlesAbout(articles ?? [], [symbol], 6), [articles, symbol]);
  return (
    <section aria-labelledby="coin-news-h" className="bg-surface rounded-xl border shadow-sm p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="coin-news-h" className="font-bold">{symbol} news</h2>
        {list.length > 0 && <Link to={`/news?topic=${encodeURIComponent(symbol)}`} className="text-sm text-accent-fg hover:underline">All {symbol} news</Link>}
      </div>
      {isPending ? <div className="mt-3 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
        : list.length === 0 ? <p className="mt-3 text-sm text-muted">No recent stories mention {symbol}.</p>
          : <ul className="divide-y">{list.map((a) => <li key={a.id}><ArticleCard article={a} size="compact" /></li>)}</ul>}
    </section>
  );
}

export default function PricesPage() {
  const [params, setParams] = useSearchParams();
  const symbol = (params.get('coin') ?? 'BTC').toUpperCase();
  const index = useCoinsIndex();
  const coin = index.data?.coins.find((c) => c.symbol === symbol);
  const detail = useCoin(coin ? symbol : null);
  const pick = (s: string) => setParams({ coin: s });
  const models = ['OLS', 'RIDGE', 'GBR'] as const;

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold">Prices</h1>
          <p className="mt-1 text-sm text-muted">Daily prices, risk and news sentiment for the {index.data?.coins.length ?? 50} largest coins.</p>
          <p className="mt-1 2xl:hidden"><DataFreshness /></p>
        </div>
        {index.data && <CoinPicker coins={index.data.coins} onPick={pick} />}
      </header>

      {index.isPending ? (
        <div role="status" aria-label="Loading prices" className="space-y-4"><div className="skeleton h-24 rounded-xl" /><div className="skeleton h-[420px] rounded-xl" /></div>
      ) : index.isError ? (
        <p role="alert" className="rounded-xl border p-8 text-center text-muted">Couldn’t load prices. They will retry automatically.</p>
      ) : !coin ? (
        <div className="rounded-xl border-2 border-dashed p-10 text-center">
          <p className="font-semibold">We don’t track “{symbol}”.</p>
          <p className="mt-1 text-sm text-muted">We follow the 50 largest coins by market value. Search above to pick one, or</p>
          <button type="button" onClick={() => pick('BTC')} className="mt-4 px-4 py-2 rounded-lg bg-accent text-on-accent font-semibold">View Bitcoin</button>
        </div>
      ) : (
        <>
          <section aria-label={`${coin.name} price`} className="flex flex-wrap items-end gap-x-6 gap-y-2 mb-6">
            <div className="flex items-center gap-3">
              {coin.image_url && <img src={coin.image_url} alt="" width={44} height={44} className="rounded-full" />}
              <div>
                <h2 className="text-xl font-bold leading-tight">{coin.name} <span className="text-muted font-semibold">{coin.symbol}</span></h2>
                <p className="text-xs text-muted">{coin.rank ? `Rank #${coin.rank} by market value` : 'Unranked'}</p>
              </div>
            </div>
            <p className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold tabular-nums tracking-tight">{usd(coin.close)}</span>
              <span className={`text-lg font-semibold tabular-nums ${toneClass(coin.return_1d)}`}>{pct(coin.return_1d)}</span>
              <span className="text-sm text-muted">24 h</span>
            </p>
            {index.data && <p className="text-xs text-muted pb-1.5">Updated {formatAgo(index.data.as_of)}</p>}
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6 min-w-0">
              {detail.data ? <PriceChart data={detail.data} hasCandles={coin.price_source === 'kraken'} />
                : detail.isError ? <p role="alert" className="rounded-xl border p-8 text-center text-muted">Couldn’t load the chart.</p>
                  : <div role="status" aria-label="Loading chart" className="skeleton h-[480px] rounded-xl" />}
              <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                <Stat label="7-day change"><span className={toneClass(coin.return_7d)}>{pct(coin.return_7d)}</span></Stat>
                <Stat label="Volatility (14 d)" hint="Annualised">{pctPlain(coin.volatility_14)}</Stat>
                <Stat label="News sentiment (7 d)" hint={`${coin.articles_7d} ${coin.articles_7d === 1 ? 'story' : 'stories'}`}>
                  <span className={sentimentTone(coin.sentiment_label)}>{num(coin.sentiment)} · {coin.sentiment_label}</span>
                </Stat>
                <Stat label="Model signals today" hint="Would each model hold it?">
                  <span className="flex gap-3 text-sm">
                    {models.map((m) => (
                      <span key={m} className="inline-flex items-center gap-0.5">
                        {m}
                        {coin.signals[m] === 1 ? <Check size={15} className="text-positive" aria-label="holds" />
                          : coin.signals[m] === 0 ? <Minus size={15} className="text-muted" aria-label="doesn’t hold" />
                            : <span className="text-muted" aria-label="no signal">?</span>}
                      </span>
                    ))}
                  </span>
                </Stat>
              </div>
            </div>
            <aside className="space-y-6">
              <WidgetPanel key={`fg-${symbol}`} type="fear-greed" config={{ coin: symbol }} className="h-72" />
              <CoinNews symbol={symbol} />
            </aside>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <WidgetPanel type="coin-sentiment" config={{ coin: symbol }} className="h-80" />
            <WidgetPanel type="coin-risk" config={{ coin: symbol }} className="h-80" />
          </div>
          <p className="mt-6 text-xs text-muted">
            Prices from {coin.price_source === 'kraken' ? 'Kraken and CoinGecko' : 'CoinGecko'}. Model signals are backtested research output, not investment advice.
          </p>
        </>
      )}
    </div>
  );
}
