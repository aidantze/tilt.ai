import { Link } from 'react-router-dom';
import type { IndexArticle } from '../../api';
import { formatAgo } from '../../api';
import { SentimentChip } from '../../widgets/library/news';
import ArticleImage from './ArticleImage';

export type CardSize = 'feature' | 'large' | 'standard' | 'compact';

/** Title first, then sentiment, date and source. Opens the article page. */
export default function ArticleCard({ article: a, size = 'standard' }: { article: IndexArticle; size?: CardSize }) {
  const meta = (
    <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
      <SentimentChip score={a.sentiment.compound} label={a.sentiment.label} />
      <span aria-hidden="true">·</span>
      <time dateTime={a.published_at} title={new Date(a.published_at).toLocaleString()}>{formatAgo(a.published_at)}</time>
      <span aria-hidden="true">·</span>
      <span className="truncate">{a.source ?? 'Unknown source'}</span>
    </span>
  );
  if (size === 'compact') {
    return (
      <Link to={`/news/${encodeURIComponent(a.id)}`} className="group/link flex gap-3 items-start py-3">
        <ArticleImage src={a.image_url} source={null} className="w-20 h-14 rounded-md shrink-0" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-snug line-clamp-3 group-hover/link:text-accent-fg group-hover/link:underline">{a.title}</span>
          {meta}
        </span>
      </Link>
    );
  }
  const big = size === 'feature' || size === 'large';
  return (
    <Link to={`/news/${encodeURIComponent(a.id)}`}
      className="group/link h-full flex flex-col bg-surface rounded-xl border shadow-sm overflow-hidden hover:shadow-md hover:border-accent/60 transition focus-visible:ring-2 focus-visible:ring-accent">
      <ArticleImage src={a.image_url} source={a.source} eager={size === 'feature'}
        className={`w-full ${size === 'feature' ? 'aspect-[16/9] xl:aspect-[2/1]' : big ? 'aspect-[2/1]' : 'aspect-[16/10]'}`} />
      <span className={`flex flex-col ${big ? 'p-5' : 'p-4'}`}>
        <span className={`font-bold leading-snug group-hover/link:text-accent-fg group-hover/link:underline ${size === 'feature' ? 'text-2xl' : big ? 'text-lg line-clamp-3' : 'text-base line-clamp-3'}`}>{a.title}</span>
        {meta}
        {size === 'feature' && a.snippet && <span className="mt-3 text-sm text-muted leading-relaxed line-clamp-3">{a.snippet}</span>}
      </span>
    </Link>
  );
}
