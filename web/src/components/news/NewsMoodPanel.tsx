import { useMemo, useState } from 'react';
import type { IndexArticle } from '../../api';
import { useMarket } from '../../api';
import { num, shortDate, signed, sentimentTone, toneClass } from '../../lib/format';
import { sentimentLabel } from '../../lib/stats';

const DAY_MS = 24 * 3600 * 1000;

/** Overall mood of the news (not one story): the market's daily sentiment reading on the −1 to +1
 * scale, how it changed, the share of positive, neutral and negative stories in the last day, and a
 * two-week trend. */
export default function NewsMoodPanel({ articles }: { articles: IndexArticle[] }) {
  const { data: market, isPending } = useMarket();
  const [active, setActive] = useState<number | null>(null);
  const s = market?.sentiment;

  const mix = useMemo(() => {
    if (!articles.length) return null;
    const newest = Math.max(...articles.map((a) => Date.parse(a.published_at)));
    const recent = articles.filter((a) => newest - Date.parse(a.published_at) <= DAY_MS && a.sentiment.compound != null);
    if (!recent.length) return null;
    const pos = recent.filter((a) => (a.sentiment.compound ?? 0) >= 0.05).length;
    const neg = recent.filter((a) => (a.sentiment.compound ?? 0) <= -0.05).length;
    return { n: recent.length, pos: pos / recent.length, neg: neg / recent.length, neu: (recent.length - pos - neg) / recent.length };
  }, [articles]);

  const trend = (s?.series.market ?? []).slice(-14);
  const dates = (s?.series.date ?? []).slice(-14);
  const marker = s?.latest != null ? Math.min(98, Math.max(2, ((s.latest + 1) / 2) * 100)) : 50;

  return (
    <section aria-labelledby="mood-h" className="h-full flex flex-col bg-surface rounded-xl border shadow-sm p-5">
      <h2 id="mood-h" className="font-bold">News mood</h2>
      <p className="text-xs text-muted">Overall sentiment of today’s crypto news</p>
      {isPending || !s ? (
        <div className="mt-4 space-y-3" role="status" aria-label="Loading news mood">
          <div className="skeleton h-9 w-40" /><div className="skeleton h-2" /><div className="skeleton h-24" />
        </div>
      ) : (
        <>
          <p className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold tabular-nums ${sentimentTone(s.label)}`}>{signed(s.latest)}</span>
            <span className={`font-semibold ${sentimentTone(s.label)}`}>{s.label}</span>
            {s.change_24h != null && (
              <span className={`ml-auto text-xs font-semibold tabular-nums ${toneClass(s.change_24h)}`} title="Change since yesterday">
                {signed(s.change_24h)} vs yesterday
              </span>
            )}
          </p>
          <div className="mt-3" aria-hidden="true">
            <div className="relative h-2 rounded-full bg-gradient-to-r from-negative via-neutral-fill to-positive">
              <span className="absolute -top-1 h-4 w-1.5 rounded bg-fg ring-2 ring-surface -translate-x-1/2" style={{ left: `${marker}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted"><span>−1 Fear</span><span>0</span><span>Greed +1</span></div>
          </div>

          {mix && (
            <div className="mt-5">
              <p className="text-xs text-muted">Last 24 hours · {mix.n} {mix.n === 1 ? 'story' : 'stories'}</p>
              <div className="mt-1.5 flex h-2.5 rounded-full overflow-hidden" aria-hidden="true">
                <span className="bg-positive" style={{ width: `${mix.pos * 100}%` }} />
                <span className="bg-neutral-fill" style={{ width: `${mix.neu * 100}%` }} />
                <span className="bg-negative" style={{ width: `${mix.neg * 100}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between text-xs tabular-nums">
                <span className="text-positive font-semibold">{Math.round(mix.pos * 100)}% positive</span>
                <span className="text-muted">{Math.round(mix.neu * 100)}% neutral</span>
                <span className="text-negative font-semibold">{Math.round(mix.neg * 100)}% negative</span>
              </p>
            </div>
          )}

          {trend.length > 1 && (
            <div className="flex-1 flex flex-col pt-5">
              <p className="text-xs text-muted h-4" aria-live="polite">
                {active != null && dates[active] ? (
                  <>
                    <span className="font-semibold text-fg">{shortDate(dates[active])}</span>
                    {' · '}
                    {trend[active] == null ? 'no stories' : (
                      <span className={`font-semibold tabular-nums ${sentimentTone(sentimentLabel(trend[active]))}`}>
                        {signed(trend[active])} {sentimentLabel(trend[active])}
                      </span>
                    )}
                  </>
                ) : `Last ${trend.length} days · hover a bar for the day’s score`}
              </p>
              <div className="relative mt-1.5 flex-1 min-h-20 flex items-center gap-1" role="group"
                aria-label={`Daily news sentiment for the last ${trend.length} days, latest ${num(s.latest)}`}
                onMouseLeave={() => setActive(null)}>
                <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" aria-hidden="true" />
                {trend.map((v, i) => {
                  const on = active === i;
                  const label = dates[i] ? `${shortDate(dates[i])}: ${v == null ? 'no stories' : `${signed(v)} ${sentimentLabel(v)}`}` : '';
                  return (
                    <span key={dates[i] ?? i} tabIndex={0} aria-label={label}
                      className={`relative flex-1 h-full flex flex-col justify-center rounded cursor-default outline-none focus-visible:ring-2 focus-visible:ring-accent ${on ? 'bg-surface-2' : ''}`}
                      onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
                      <span className={`block rounded-sm transition-opacity ${v == null ? 'bg-surface-2' : v >= 0 ? 'bg-positive self-stretch' : 'bg-negative self-stretch'} ${v == null ? '' : on ? 'opacity-100' : 'opacity-60'}`}
                        style={{ height: `${Math.max(4, Math.min(50, Math.abs(v ?? 0) * 100))}%`, transform: v != null && v < 0 ? 'translateY(50%)' : 'translateY(-50%)' }} />
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
