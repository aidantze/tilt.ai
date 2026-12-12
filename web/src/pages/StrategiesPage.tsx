import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useNewsIndex, useStrategies } from '../api';
import type { Strategies } from '../api';
import ArticleCard from '../components/news/ArticleCard';
import DataFreshness from '../components/DataFreshness';
import { num, pct, pctPlain, toneClass } from '../lib/format';
import { articlesAbout } from '../lib/news';
import WidgetPanel from '../widgets/WidgetPanel';
import { STRATEGY_IDS, STRATEGY_NAMES, useStrategyColors, type StrategyId } from '../widgets/library/shared';

const MODEL_RULE = 'It holds a coin for the next day when its forecast return is above zero, unless that coin’s news that day was negative.';
const ABOUT: Record<StrategyId, string> = {
  EW: 'The benchmark: holds every tracked coin in equal amounts, rebalanced daily. A model is only useful if it beats this.',
  OLS: `Ordinary least squares: a straight-line fit of each coin’s next-day return on recent returns, volatility, momentum and news sentiment. ${MODEL_RULE}`,
  RIDGE: `Ridge regression: the same straight-line fit as OLS but with its weights shrunk towards zero, which makes it steadier on noisy data. ${MODEL_RULE}`,
  GBR: `Gradient boosting: many small decision trees, each correcting the last, so it can pick up non-linear patterns the linear models miss. ${MODEL_RULE}`,
};

const isStrategy = (x: string | null): x is StrategyId => Boolean(x && (STRATEGY_IDS as readonly string[]).includes(x));

function StrategyCard({ s, color, active, dim, onClick }: { s: Strategies['strategies'][number]; color: string; active: boolean; dim: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      style={active ? { borderColor: color, boxShadow: `0 0 0 3px ${color}55` } : undefined}
      className={`text-left rounded-xl border p-4 transition bg-surface shadow-sm hover:shadow-md hover:border-accent/60 hover:bg-surface-2/40 focus-visible:ring-2 focus-visible:ring-accent
        ${dim ? 'opacity-55 hover:opacity-100' : ''}`}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
        {STRATEGY_NAMES[s.id]}
      </p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${toneClass(s.metrics.total_return)}`}>{pct(s.metrics.total_return)}</p>
      <p className="mt-1 text-xs text-muted tabular-nums">Sharpe {num(s.metrics.sharpe)} · Max drawdown {pctPlain(s.metrics.max_drawdown)}</p>
    </button>
  );
}

function HoldingsNews({ data, highlight }: { data: Strategies; highlight?: StrategyId }) {
  const { articles, isPending } = useNewsIndex();
  const model = highlight && highlight !== 'EW' ? highlight : null;
  const held = useMemo(
    () => [...new Set(data.current_signals.filter((s) => !model || s.strategy === model).map((s) => s.symbol))],
    [data, model],
  );
  const list = useMemo(() => articlesAbout(articles ?? [], held, 6), [articles, held]);
  const who = model ? STRATEGY_NAMES[model] : 'the models';
  return (
    <section aria-labelledby="holdings-news-h" className="bg-surface rounded-xl border shadow-sm p-5 h-full">
      <h2 id="holdings-news-h" className="font-bold">News about coins {who} {model ? 'holds' : 'hold'} today</h2>
      <p className="text-xs text-muted mt-0.5">
        {held.length ? `${held.length} ${held.length === 1 ? 'coin' : 'coins'}: ${held.slice(0, 8).join(', ')}${held.length > 8 ? '…' : ''}` : `${who} ${model ? 'holds' : 'hold'} no coins for ${data.signal_date}.`}
        {highlight === 'EW' && ' Equal weight holds every coin, so this shows the models’ picks.'}
      </p>
      {isPending ? <div className="mt-3 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
        : list.length === 0 ? <p className="mt-3 text-sm text-muted">No recent stories about these coins.</p>
          : <ul className="divide-y">{list.map((a) => <li key={a.id}><ArticleCard article={a} size="compact" /></li>)}</ul>}
    </section>
  );
}

export default function StrategiesPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('highlight')?.toUpperCase() ?? null;
  const highlight = isStrategy(raw) ? raw : undefined;
  const { data, isPending, isError } = useStrategies();
  const config = useMemo(() => ({ highlight }), [highlight]);
  const colors = useStrategyColors();
  const toggle = (id: StrategyId) => setParams(highlight === id ? {} : { highlight: id }, { replace: true });

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div className="max-w-3xl">
          <h1 className="text-3xl font-extrabold">Strategies</h1>
          <p className="mt-1 text-sm text-muted">
            Three models that use price and news sentiment to pick coins each day, compared with simply holding everything.
            Pick a strategy to highlight it on every chart.
          </p>
          <p className="mt-1 2xl:hidden"><DataFreshness /></p>
        </div>
        {highlight && (
          <button type="button" onClick={() => setParams({}, { replace: true })} className="self-start lg:self-auto px-3 py-2 rounded-lg border text-sm font-semibold hover:bg-surface-2">
            Compare all
          </button>
        )}
      </header>

      {isError ? (
        <p role="alert" className="rounded-xl border p-8 text-center text-muted">Couldn’t load the strategies. They will retry automatically.</p>
      ) : isPending || !data ? (
        <div role="status" aria-label="Loading strategies" className="grid gap-4 grid-cols-2 lg:grid-cols-4">{STRATEGY_IDS.map((id) => <div key={id} className="skeleton h-28 rounded-xl" />)}</div>
      ) : (
        <>
          <div role="group" aria-label="Highlight a strategy" className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {data.strategies.map((s) => (
              <StrategyCard key={s.id} s={s} color={colors[s.id]} active={highlight === s.id} dim={Boolean(highlight && highlight !== s.id)} onClick={() => toggle(s.id)} />
            ))}
          </div>
          <p className="mt-3 text-xs text-muted" aria-live="polite">
            {highlight ? <><span className="font-semibold" style={{ color: colors[highlight] }}>{STRATEGY_NAMES[highlight]}.</span> {ABOUT[highlight]}</>
              : `Tested on ${data.test_window.from} to ${data.test_window.to} after training on earlier data, with ${data.cost_bps} bps cost per trade.`}
          </p>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <WidgetPanel type="equity-curves" config={config} className="h-96 lg:col-span-2" />
            <WidgetPanel type="strategy-metrics" config={config} className="h-80" />
            <WidgetPanel type="strategy-radar" config={config} className="h-80" />
            <WidgetPanel type="rolling-sharpe" config={config} className="h-80" />
            <WidgetPanel type="rolling-vol" config={config} className="h-80" />
            <WidgetPanel type="monthly-returns" config={config} className="h-72 lg:col-span-2" />
            <WidgetPanel type="return-distribution" config={config} className="h-80" />
            <WidgetPanel type="strategy-correlation" config={config} className="h-80" />
            <WidgetPanel type="current-signals" config={config} className="h-[28rem]" />
            <div className="lg:h-[28rem] overflow-auto rounded-xl"><HoldingsNews data={data} highlight={highlight} /></div>
          </div>
          <p className="mt-6 text-xs text-muted">{data.disclaimer}</p>
        </>
      )}
    </div>
  );
}
