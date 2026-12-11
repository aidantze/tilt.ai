import { useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Link2 } from 'lucide-react';
import { formatAgo, useCoin, useCoinsIndex, useNewsIndex, type IndexArticle } from '../api';
import ArticleCard from '../components/news/ArticleCard';
import ArticleImage from '../components/news/ArticleImage';
import { useToast } from '../components/ui/Toast';
import { num, pct, sentimentTone, signed, toneClass, usd } from '../lib/format';
import { moveSince, relatedArticles } from '../lib/news';

function CoinMove({ symbol, publishedAt }: { symbol: string; publishedAt: string }) {
  const index = useCoinsIndex();
  const coin = index.data?.coins.find((c) => c.symbol === symbol);
  const detail = useCoin(coin ? symbol : null);
  const since = detail.data ? moveSince(detail.data.ohlcv.date, detail.data.ohlcv.close, publishedAt) : null;
  if (!coin) return null;
  return (
    <li className="flex items-center gap-3 py-2.5">
      {coin.image_url ? <img src={coin.image_url} alt="" width={28} height={28} className="rounded-full" /> : <span className="h-7 w-7 rounded-full bg-surface-2" />}
      <span className="min-w-0 flex-1">
        <Link to={`/prices?coin=${encodeURIComponent(symbol)}`} className="font-semibold hover:underline">{symbol}</Link>
        <span className="block text-xs text-muted truncate">{coin.name} · {usd(coin.close)}</span>
      </span>
      <span className="text-right text-xs tabular-nums">
        <span className={`block font-semibold text-sm ${toneClass(coin.return_1d)}`}>{pct(coin.return_1d)} <span className="text-muted font-normal text-xs">24 h</span></span>
        {since
          ? <span className={toneClass(since.change)}>{pct(since.change)} <span className="text-muted">since story</span></span>
          : <span className={toneClass(coin.return_7d)}>{pct(coin.return_7d)} <span className="text-muted">7 d</span></span>}
      </span>
    </li>
  );
}

function Bar({ label, value, className }: { label: string; value: number | null; className: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums text-muted">{value == null ? '–' : `${Math.round(value * 100)}%`}</span></div>
      <div className="mt-1 h-2 rounded-full bg-surface-2 overflow-hidden">
        <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.max(0, Math.min(1, value ?? 0)) * 100}%` }} />
      </div>
    </div>
  );
}

function SentimentPanel({ a }: { a: IndexArticle }) {
  const s = a.sentiment;
  const marker = ((s.compound ?? 0) + 1) / 2;
  return (
    <section aria-labelledby="sentiment-h" className="bg-surface rounded-xl border shadow-sm p-5">
      <h2 id="sentiment-h" className="font-bold">Sentiment</h2>
      <p className="mt-2 flex items-baseline gap-2">
        <span className={`text-3xl font-extrabold tabular-nums ${sentimentTone(s.label)}`}>{signed(s.compound)}</span>
        <span className={`font-semibold ${sentimentTone(s.label)}`}>{s.label}</span>
      </p>
      <div className="mt-3" aria-hidden="true">
        <div className="relative h-2 rounded-full bg-gradient-to-r from-negative via-neutral-fill to-positive">
          <span className="absolute -top-1 h-4 w-1.5 rounded bg-fg ring-2 ring-surface" style={{ left: `calc(${marker * 100}% - 3px)` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted"><span>−1 Fear</span><span>0</span><span>Greed +1</span></div>
      </div>
      <div className="mt-5 space-y-2.5">
        <Bar label="Positive" value={s.pos} className="bg-positive" />
        <Bar label="Neutral" value={s.neu} className="bg-neutral-fill" />
        <Bar label="Negative" value={s.neg} className="bg-negative" />
      </div>
      {(s.vader != null || s.hf != null) && (
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-surface-2 p-3"><dt className="text-xs text-muted">Word-based (VADER)</dt><dd className="font-semibold tabular-nums">{signed(s.vader)}</dd></div>
          <div className="rounded-lg bg-surface-2 p-3"><dt className="text-xs text-muted">Language model</dt><dd className="font-semibold tabular-nums">{signed(s.hf)}</dd></div>
        </dl>
      )}
      <p className="mt-4 text-xs text-muted leading-relaxed">
        Scored from the headline and summary{s.vader != null || s.hf != null ? ' by two models; the score is their average' : ''}. Compound score {num(s.compound)}.
      </p>
    </section>
  );
}

export default function NewsArticlePage() {
  const { articleId = '' } = useParams();
  const { articles, complete, isPending, isError } = useNewsIndex();
  const notify = useToast();
  const article = articles?.find((a) => a.id === articleId);
  const related = useMemo(() => (article && articles ? relatedArticles(article, articles) : []), [article, articles]);
  const coins = article?.symbols.filter((s) => s !== 'MARKET') ?? [];

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(window.location.href); notify('Link copied.'); } catch { notify('Your browser blocked copying.'); }
  };

  // Back goes to wherever the reader came from (dashboard, prices, search…); opened directly,
  // there is no earlier page in this tab, so it goes to the news page instead.
  const navigate = useNavigate();
  const location = useLocation();
  const hasHistory = location.key !== 'default';
  const back = (
    <button type="button" onClick={() => (hasHistory ? navigate(-1) : navigate('/news'))}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
      <ArrowLeft size={16} aria-hidden="true" /> {hasHistory ? 'Back' : 'All news'}
    </button>
  );

  if (isPending || (!articles && !isError)) {
    return (
      <div role="status" aria-label="Loading article" className="container mx-auto px-4 sm:px-6 py-8 max-w-6xl">
        {back}
        <div className="mt-6 skeleton h-10 w-3/4" /><div className="mt-3 skeleton h-4 w-1/3" /><div className="mt-6 skeleton h-72 w-full rounded-xl" />
      </div>
    );
  }
  if (!article) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-8 max-w-3xl">
        {back}
        <div className="mt-8 rounded-xl border-2 border-dashed p-10 text-center">
          <h1 className="text-xl font-bold">{isError ? 'Couldn’t load this story' : 'Story not found'}</h1>
          <p className="mt-2 text-sm text-muted">
            {isError ? 'The news data didn’t load. It will retry automatically.'
              : complete ? 'We keep stories for 180 days, so this one may have expired.'
                : 'It may be older than the newest 200 stories. The full 180-day archive appears after the next data update.'}
          </p>
          <Link to="/news" className="mt-5 inline-block px-4 py-2 rounded-lg bg-accent text-on-accent font-semibold">Browse the news</Link>
        </div>
      </div>
    );
  }

  const source = article.source ?? 'the publisher’s site';
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-6xl">
      {back}
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">{article.title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="font-semibold text-fg">{article.source ?? 'Unknown source'}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={article.published_at}>{new Date(article.published_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
            <span className="text-xs">({formatAgo(article.published_at)})</span>
          </p>
          <ArticleImage src={article.image_url} source={article.source} eager className="mt-6 w-full aspect-[16/9] rounded-xl" />
          {article.snippet && <p className="mt-6 text-lg leading-relaxed">{article.snippet}</p>}
          <p className="mt-3 text-sm text-muted">This is the publisher’s summary. The full story is on their site.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={article.url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent text-on-accent font-semibold hover:opacity-90">
              Read the full article on {source} <ExternalLink size={16} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
            </a>
            <button type="button" onClick={copyLink} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border font-semibold hover:bg-surface-2">
              <Link2 size={16} aria-hidden="true" /> Copy link
            </button>
          </div>
        </article>

        <aside className="space-y-6">
          <SentimentPanel a={article} />
          <section aria-labelledby="coins-h" className="bg-surface rounded-xl border shadow-sm p-5">
            <h2 id="coins-h" className="font-bold">{coins.length ? 'Coins in this story' : 'Topic'}</h2>
            {coins.length ? (
              <ul className="mt-1 divide-y">{coins.map((s) => <CoinMove key={s} symbol={s} publishedAt={article.published_at} />)}</ul>
            ) : (
              <p className="mt-2 text-sm text-muted">{article.is_macro ? 'A general market or economy story, not about one coin.' : 'Tagged as general crypto market news.'}</p>
            )}
          </section>
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-h" className="mt-12">
          <h2 id="related-h" className="text-xl font-bold mb-4">Related stories</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((a) => <ArticleCard key={a.id} article={a} />)}
          </div>
        </section>
      )}
    </div>
  );
}
