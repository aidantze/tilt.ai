import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Sparkles } from 'lucide-react';
import { useNewsLatest, useSummary, formatAgo } from '../../api';
import type { NewsLatest } from '../../api';
import { signed, sentimentTone } from '../../lib/format';
import { dedupeArticles } from '../../lib/news';
import { useWidgetExport } from '../exportContext';
import type { WidgetProps } from '../types';
import { Empty, WidgetStatus } from './shared';

type Article = NewsLatest['articles'][number];

export function filterByTopic<T extends Pick<Article, 'symbols' | 'is_macro'>>(articles: T[], topic: string): T[] {
  if (topic === 'ALL') return articles;
  if (topic === 'MARKET') return articles.filter((a) => a.is_macro || a.symbols.includes('MARKET'));
  return articles.filter((a) => a.symbols.includes(topic));
}

export function SentimentChip({ score, label }: { score: number | null; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${sentimentTone(label)}`} title={`Sentiment ${label}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{signed(score)}
      <span className="sr-only"> sentiment, {label}</span>
    </span>
  );
}

export function TopNews({ config, expanded }: WidgetProps) {
  const { data, isPending, isError } = useNewsLatest();
  const topic = config.topic ?? 'ALL';
  const articles = useMemo(() => filterByTopic(dedupeArticles(data?.articles ?? []), topic).slice(0, expanded ? 30 : 8), [data, topic, expanded]);
  useWidgetExport(useMemo(() => ({
    table: { columns: ['published_at', 'source', 'title', 'sentiment', 'label', 'symbols', 'url'], rows: articles.map((a) => [a.published_at, a.source, a.title, a.sentiment.compound, a.sentiment.label, a.symbols.join(' '), a.url]) },
    json: { topic, headlines: articles.slice(0, 10).map((a) => ({ title: a.title, source: a.source, published_at: a.published_at, sentiment: a.sentiment.compound })) },
  }), [articles, topic]));
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {articles.length === 0 ? <Empty>No recent stories for this topic.</Empty> : (
        <ul className="divide-y">
          {articles.map((a, i) => (
            <li key={a.id} className="py-2 first:pt-0">
              <Link to={`/news/${a.id}`} className="group/link flex gap-3 items-start">
                {(i === 0 || expanded) && a.image_url && (
                  <img src={a.image_url} alt="" loading="lazy" className={`${i === 0 ? 'w-24 h-16' : 'w-16 h-11'} object-cover rounded-md shrink-0 bg-surface-2`}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                )}
                <span className="min-w-0">
                  <span className={`block font-semibold leading-snug group-hover/link:text-accent-fg group-hover/link:underline ${i === 0 ? 'text-base' : 'text-sm'}`}>{a.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <SentimentChip score={a.sentiment.compound} label={a.sentiment.label} />
                    <span>{a.source ?? 'Unknown source'}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={a.published_at}>{formatAgo(a.published_at)}</time>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetStatus>
  );
}

export function AiSummary() {
  const { data, isPending, isError } = useSummary();
  useWidgetExport(useMemo(() => data && {
    table: { columns: ['headline', 'text'], rows: [[data.headline, data.paragraphs.join(' ')], ...data.key_points.map((k) => ['key point', k.text])] },
    json: { headline: data.headline, paragraphs: data.paragraphs, key_points: data.key_points.map((k) => k.text) },
  }, [data]));
  return (
    <WidgetStatus loading={isPending} error={isError}>
      {data && (
        <div className="space-y-3 text-sm">
          <p className="text-base font-bold leading-snug">{data.headline}</p>
          {data.paragraphs.map((p) => <p key={p} className="leading-relaxed">{p}</p>)}
          {data.key_points.length > 0 && (
            <ul className="space-y-1">
              {data.key_points.map((k) => (
                <li key={k.text} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />{k.text}</li>
              ))}
            </ul>
          )}
          {data.sources.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted uppercase tracking-wide">Sources</p>
              <ul className="mt-1 space-y-0.5">
                {data.sources.slice(0, 4).map((s) => (
                  <li key={s.id}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-accent-fg hover:underline">
                      {s.title}<ExternalLink size={11} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="flex items-center gap-1 text-[11px] text-muted">
            <Sparkles size={12} aria-hidden="true" />
            {data.method === 'gemini' ? `Written by AI (${data.model ?? 'Gemini'}); it can make mistakes.` : 'Written automatically from today’s numbers.'}{' '}
            Updated {formatAgo(data.as_of)}.
          </p>
        </div>
      )}
    </WidgetStatus>
  );
}
