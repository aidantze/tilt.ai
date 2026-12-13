# tilt.ai: from static prototype to live data platform

Status: proposal, on branch `feat/live-data-platform`. Nothing is built yet.
This doc covers the options, the recommended design, and the data contracts.
Later PRs implement it one piece at a time.

## 1. Where things stand

| Area | Today | Problem |
|---|---|---|
| Backend (`../fins3645_project`) | Four stages run by hand (`run_stage1_2.py`, `run_stage3_4.py`), with lines commented in and out between runs | Runs once. No schedule, no incremental updates, no stored history. |
| Outputs | CSVs, plus ~30 matplotlib PNGs and TSV `.txt` tables uploaded by hand to Cloudinary | The frontend shows pictures of charts, not data. Nothing updates. |
| Frontend | CRA + Tailwind. Pages hard-code Cloudinary URLs and mock news. Fixed grid. | Can't resize panels or hover data. Mostly placeholders. `react-scripts` is deprecated. |
| External calls | CoinDesk Data API (OHLCV, top list, news; its free plan has since ended) and the **Hugging Face Inference API** (sentiment) | The old `api-inference.huggingface.co` endpoint is gone, and free HF accounts no longer get monthly credits, so this call would now cost money. See 3.6. |

Fixed constraints: spend nothing, Netlify stays on the free plan at its current domain,
and the product is display-only (no trading, no accounts that hold money). External APIs
are kept to a short list of exceptions:

| Service | Used for | Free? |
|---|---|---|
| CoinGecko Demo API | top list, prices, daily history | Free key, 10k calls/month, non-commercial, attribution (see 3.3) |
| Kraken public API | daily OHLC candles | Keyless public market data |
| GNews | crypto news | Free non-commercial plan, 100 req/day, 12h delay |
| Hugging Face Hub | *downloading* the sentiment model weights once (cached) | Yes, a file download, not paid inference |
| Google Gemini API | AI summary | Free tier, limits shown per project in AI Studio (see 3.5) |
| GitHub (Actions + Pages) | running the pipeline, serving the JSON | Yes, on a public repo |

### Model issues to fix during the port

These make the current "predicted return" figures look much better than they are:

1. **Target leakage.** The target is the same-day `return`, but the features include
   same-day `close`/`high`/`low` and `strev_weekly`, which *is* `return`. The models can
   read the answer. Fix: predict **next-day** return (`return.shift(-1)` per symbol) and
   only use information available at the close of day *t*.
2. **Shuffled split on a time series.** `train_test_split(shuffle=True)` trains on the
   future. Fix: split by date (walk-forward, or train on everything before the last N days).
3. **Rolling windows cross symbol boundaries.** In stage 2, `usd_v_*`, `momentum_*` and
   `VaR_5` are `.shift().rolling()` on a series that isn't grouped by symbol (or is
   grouped only for the shift). The first rows of each coin are computed from the
   previous coin's data. Fix: `groupby("symbol").transform(...)` for each rolling feature.

## 2. Options

"Real-time" here means **near-real-time**: the inputs are daily OHLCV candles and news
articles. Tick-level streaming would need exchange websockets (another external API)
and an always-on server (costs money), so every option below is a scheduled refresh.

### A. GitHub Actions cron → static JSON on GitHub Pages → React fetches it ✅ recommended
A scheduled workflow runs the Python pipeline, writes versioned JSON files, and pushes
them to a `data` branch served by GitHub Pages. The Netlify app fetches that JSON at
runtime and polls for updates.

- **Pros:** $0, since Actions minutes are unlimited on public repos. No server to babysit.
  Netlify never rebuilds for data changes, so its free deploy quota is only used on code
  pushes. The pipeline stays plain Python/pandas (the code you already have). Data is
  CDN-cached, CORS-open and inspectable as files. Every run is logged in the Actions tab.
- **Cons:** Cron can run 5–15+ min late at busy times. GitHub disables scheduled workflows
  after 60 days with no repo activity (the workflow's own commits keep it alive, and you
  can re-enable it with one click). Pages caches for ~10 min, so the effective freshness
  is about 15 min at best.

### B. Your Mac runs the pipeline (launchd/cron) and `git push`es the JSON
- **Pros:** Free, simple, can use any local model.
- **Cons:** Only updates while the laptop is awake and online. Secrets live on the laptop.
  No run history. This is what "manual" looks like with extra steps.

### C. Always-on API server (FastAPI on Render/Fly/Railway free tier) + database
- **Pros:** True request/response API. Could stream with SSE/websockets.
- **Cons:** Free tiers sleep (cold starts of 30–60s) or need a card on file. Free tiers
  change often, and an expired free Postgres means lost data. More to operate, and it
  would serve the same daily data anyway. Overkill for read-only dashboards.

### D. Netlify Functions / Scheduled Functions
- **Pros:** Everything in one place.
- **Cons:** Scheduled functions are JS/TS/Go (no pandas, sklearn or nltk) with short
  timeouts. They also spend the free plan's usage allowance. You'd have to rewrite the
  whole pipeline in JS.

### E. Pipeline writes to a hosted DB (Supabase/Firebase free) and the frontend reads it
- **Pros:** Real queries, realtime subscriptions.
- **Cons:** It's another external service. Supabase free projects pause after a week of
  inactivity. Public anon keys need careful row-level security. Not needed for
  append-mostly daily data.

### F. Browser-only: frontend calls the data APIs directly and scores sentiment in JS
- **Pros:** No backend at all.
- **Cons:** Exposes the API key, and every visitor uses up your rate limit. You can't
  train or keep history, so the regression and strategies are gone.

**Why A:** it's the only option that is truly free, always on, and keeps your Python
code largely as-is. It's also the least work: one workflow file plus refactoring the
scripts into idempotent functions. If you ever outgrow it, the JSON contracts below
are the same shape an API server would return, so C becomes a drop-in later.

## 3. Recommended design

```
                 ┌──────────── GitHub (public repo aidantze/tilt.ai) ────────────┐
 Data APIs ────▶│ Actions cron ─▶ pipeline/ (Python)                             │
 (OHLCV, news)   │    • ingest  (incremental)                                     │
                 │    • features / sentiment (VADER + lexicon + local HF model)   │
                 │    • model + strategies + metrics                              │
                 │    • summary (Gemini, with template fallback)  ◀── Gemini API  │
                 │    • export  ─▶ JSON (validated against /schema)               │
                 │              └▶ force-push snapshot to `data` branch ─▶ Pages  │
                 └───────────────────────────────────────────────────────────────┘
                                                          │ https://aidantze.github.io/tilt.ai/api/v1/*.json
 Netlify (free, builds only on main code pushes) ── React app ── polls meta.json, refetches changed files
```

### 3.1 One repo or two? → One repo (monorepo)

```
tilt.ai/
├── web/                 # React app (moved from repo root; Netlify base dir = web)
├── pipeline/            # Python package (ported from fins3645_project)
│   ├── tilt_pipeline/
│   │   ├── sources/     # http.py (session, retries, 429 backoff, call counter)
│   │   │                # coingecko.py · kraken.py · gnews.py (fixed-column DataFrames)
│   │   ├── universe.py  # top-50 list, CoinGecko id ↔ symbol ↔ Kraken pair mapping
│   │   ├── ingest.py    # incremental prices + news into the store
│   │   ├── checks.py    # data-quality checks run before every publish
│   │   ├── features.py  # stage 2 OHLCV features (grouping fixed)
│   │   ├── text.py      # cleaning, tokenising, common words
│   │   ├── sentiment.py # VADER + custom lexicon + local distilroberta (transformers)
│   │   ├── model.py     # OLS / Ridge / GBR, walk-forward, next-day target
│   │   ├── metrics.py   # Sharpe, Sortino, MDD, rolling vol, correlations
│   │   ├── summary.py   # Gemini summary, template fallback
│   │   ├── export.py    # writes api/v1/*.json, validates against schema/
│   │   └── store.py     # read/write Parquet store
│   ├── lexicon/vader_custom_lexicon.py
│   ├── cli.py           # `python -m tilt_pipeline run --job hourly|daily [--backfill] [--offline DIR]`
│   ├── tests/           # unit/ · fixtures/ (recorded API responses) · e2e/ · live/
│   └── pyproject.toml
├── schema/              # JSON Schema: single source of truth for both sides
├── .github/workflows/   # pipeline.yml (cron) · test.yml (PR CI) · manual-checks.yml (manual only)
├── netlify.toml         # base=web, ignore builds when only pipeline/ or docs/ change
└── docs/
```

Why one repo: the backend and frontend share one contract (`schema/`). A change to a
field is one PR that updates the exporter, the schema and the UI together, with CI
checking they agree. It's a solo project, so splitting into two repos would only add
coordination with nothing in return. Netlify's `base` and `ignore` settings keep
pipeline-only commits from triggering (and spending) builds.

### 3.2 Storage

- **Working store:** Parquet files on the `data` branch, `store/`:
  `ohlcv.parquet` (symbol, date, OHLCV), `news.parquet` (one row per article, deduped by
  article URL hash), `sentiment.parquet` (per article scores), `coins.parquet` (universe).
  Parquet is columnar and compressed, ~10x smaller than CSV, and pandas reads it natively.
- **Published API:** `api/v1/*.json` on the same branch, served by GitHub Pages.
- **No git history bloat:** each run rebuilds the `data` branch as a *single orphan commit*
  and force-pushes it. The branch is always one snapshot, and history lives inside the
  Parquet files, not in git. `main` never receives data commits.
- **Safety net:** each run also uploads the store as a workflow artifact (90-day
  retention, free) so a bad run can be rolled back.
- **Retention:** OHLCV keeps everything (50 coins × 365 days ≈ tiny). News keeps a rolling
  180 days of full rows. Older articles are reduced to their daily sentiment aggregates.
- **News text:** the store keeps cleaned text for scoring, but the public JSON publishes
  only title, a short snippet, source and the link back to the article. It never
  republishes full article bodies.

### 3.3 Running the pipeline, and how often

One workflow, two cron triggers, plus a manual trigger:

| Job | Cron (UTC) | Does | Why this cadence |
|---|---|---|---|
| `hourly` | `23 * * * *` | CoinGecko `/coins/markets` for all tracked coins (1 call: price, 24h high/low/volume, market cap). GNews: 1 market query + up to 2 rotating coin queries. Score new articles. Rebuild `market`, `news`, `coins/*`, `meta`. | News is the fastest-moving input. About 1 price call and ≤3 news calls per run. |
| `daily` | `41 0 * * *` | Everything in hourly, plus yesterday's daily candle per coin (Kraken where listed, otherwise CoinGecko 4-hour candles aggregated to the UTC day), refresh of the coin universe, stage-2 features, model retrain (walk-forward), strategies, metrics and the Gemini summary. | Daily candles close at 00:00 UTC. Retraining more often adds nothing. |
| `workflow_dispatch` | manual | Either job, plus `--backfill` for first load. | Bootstrap, debugging. |

- `concurrency: pipeline` so runs never overlap.
- **Backup scheduler.** GitHub's cron is best-effort and in practice can skip scheduled runs
  for hours, so two Netlify scheduled functions (`web/netlify/functions/pipeline-hourly.mts`
  and `pipeline-daily.mts`, same times) also start the workflow via `workflow_dispatch`
  with `auto: true`, using the Netlify variable `PIPELINE_DISPATCH_TOKEN` (fine-grained
  token, this repo only, Actions read/write). Every automatic run first checks the published
  `meta.json` (`pipeline/scripts/should_run.py`): an hourly run skips if data is under 40 min
  old, a daily run skips if a daily already ran that UTC day. So either scheduler alone
  keeps the site fresh, and both together don't double the API calls. Manual runs never skip.
- Each run takes about 2–4 min (most of it installing dependencies and the cached sentiment
  model). On a public repo the minutes are free.
- `COINGECKO_DEMO_API_KEY`, `GNEWS_API_KEY`, `HF_TOKEN` (optional, faster model download)
  and `GEMINI_API_KEY` live in **GitHub Actions secrets**, never in code. Locally they
  live in a gitignored `.env`.

**Data sources (CoinDesk's free plan has ended).** Checked 2026-12-10 against the official
pricing/docs pages and with live test calls:

| Need | Source | Plan | Limits that matter |
|---|---|---|---|
| Top-50 universe, current price, 24h stats, market cap | **CoinGecko Demo API** (free key, no card) | $0, no trial wording, "accessible to all CoinGecko users at zero cost" | 10k calls/month, 100/min, 1 year of daily history. Non-commercial (commercial licence starts at paid Basic). **Attribution required**: "Data provided by CoinGecko" with a link. |
| 365-day daily backfill (close, volume, market cap) | CoinGecko `/coins/{id}/market_chart?days=365&interval=daily` | same | Daily close/volume only. Free OHLC for 365 days comes as **4-day** candles; `interval=daily` OHLC is paid-only. |
| True daily OHLC candles | **Kraken public `/0/public/OHLC`** (keyless) | public market data | Daily candles, last 720 days, per pair. Only coins Kraken lists. Counter-based rate limit, fine for ~50 calls/day. |
| Crypto news | **GNews free** (free key) | "for non-commercial projects". Paid plans fall back to Free when they end, so Free is permanent. | 100 req/day, 10 articles/req, **12h delay**, last 30 days, content cut to **250 chars**. Attribution appreciated, not required. |
| Backup news (optional) | NewsData.io free (crypto endpoint) | "for testing & personal projects" | 200 credits/day, 12h delay, 48h history. Attribution required. Terms say "personal or internal business purposes", so a public dashboard is a grey area. Ask them before enabling. |

Ruled out: **CoinDesk** (free plan ended, and the news endpoint now returns
401 "API key required"), **CryptoPanic** (now paid-only, from $50/week), **NewsAPI.org**
(free plan is development-only, no production), **CoinDesk / Cointelegraph RSS** (their
terms forbid automated access, and Cointelegraph also bans AI processing of its content),
**CoinPaprika** (free plan refuses historical OHLCV), **CoinCap v2** (shut down), and
**Binance** (keyless and generous, but `api.binance.com` blocks US IPs and GitHub's
runners are in the US). Binance.US (`api.binance.us`) is a possible extra candle source
if Kraken's coverage isn't enough.

**What this changes:**
- **Blocked publishers.** GNews returns stories from many outlets. Articles from publishers
  whose terms forbid automated use or AI processing are dropped at ingest and purged from
  the store (`BLOCKED_NEWS_DOMAINS` in `ingest.py`; currently `cointelegraph.com`).
- **Sentiment runs on title + description.** No free source gives full article bodies (GNews
  cuts content at 250 chars), so the old `n_words > 200` filter goes. VADER and the
  distilroberta model both work well on headline-length text.
- **News lags by ~12h** on the free tier. The UI labels it ("headlines appear ~12h after
  publication"). Prices stay hourly.
- **OHLC history:** coins listed on Kraken get full daily candles from day one. For the rest,
  the backfill has close/volume only (price line instead of candles), and real candles
  build up daily from then on. Model features move to returns, volume and volatility, which
  are better features anyway and don't need open/high/low.

| Call budget | CoinGecko | GNews | Kraken |
|---|---|---|---|
| One-off backfill | ~51 (markets + 50 × market_chart) | ~30 (30 days, market + top coins) | ~50 (one 720-day call per pair) |
| Hourly × 24 | 24/day | ≤72/day | – |
| Daily | ≤50 (aggregating candles for non-Kraken coins) | – | ≤50 |
| **Steady state** | **~2.2k/month of 10k** | **≤72/day of 100** | well under its limit |

The pipeline records calls used per source in `meta.json` and backs off on 429s. If a
source fails, the site keeps serving the last good snapshot.
- **Frontend freshness:** the app polls `meta.json` every 5 min. If `generated_at` has
  changed, it refetches only the files whose `etag` changed. The UI shows "Updated 12 min ago".

### 3.4 Frontend stack

The page-by-page build plan (PRs 6–9) lives in [FRONTEND_PLAN.md](FRONTEND_PLAN.md).

| Need | Choice | Why |
|---|---|---|
| Build tool | **Vite** (replace CRA) | CRA is deprecated. Vite builds much faster (fewer Netlify credits per deploy) and needs no ejecting. |
| Data fetching | **TanStack Query** | Caching, background refetch, polling, loading/error states. |
| Resizable, draggable panels | **react-grid-layout** | Drag, resize and responsive breakpoints. Layout saved per user in `localStorage`, with a "Reset layout" button. |
| Charts | **Apache ECharts** (`echarts-for-react`) | One library covers everything: candlestick + volume, line, bar, gauge (fear/greed), radar, heatmap (correlation, performance), histogram. Fast with canvas, themeable for dark mode. |
| (optional) Price chart | **TradingView lightweight-charts** | The best-feeling OHLC chart. Apache-2.0, a library not an API. Use only on the coin page if ECharts candles feel lacking. |
| Tables | **TanStack Table** | Sort/filter for the coin and signal tables. |
| UI | Tailwind (already in use) + `lucide-react` (already in use) | Keep what works. |
| Types | `json-schema-to-typescript` generates TS types from `schema/` | The frontend breaks at build time, not at runtime, if the contract changes. |

Page by page:
- **Dashboard:** KPI tiles (market sentiment, fear/greed label, # coins up/down, best/worst
  24h), fear/greed gauge, market sentiment vs BTC price, top movers, latest news with
  sentiment chips, **AI summary card**.
- **Coin (`/coins/:symbol`, replaces the BTC-only `/prices`):** candlestick + volume,
  sentiment overlay, model prediction and signal per strategy, rolling vol/Sharpe,
  return histogram, coin-specific news.
- **Strategies:** equity curves vs buy-and-hold, metrics table, radar, heatmap,
  current signals.
- **News:** searchable/filterable list (coin, sentiment, date) with links to the source.
- The login/settings pages stay cosmetic or get removed. Nothing is gated, since this is display-only.

### 3.5 The AI summary (Gemini)

- **Off until switched on.** It runs only when the repository variable `TILT_GEMINI_SUMMARY`
  is `1` and `GEMINI_API_KEY` is set. Turn it on only for a key whose Google project has
  **no billing account** (AI Studio shows the plan as Free): with billing on, every call is
  charged.
- **Model:** `GEMINI_MODEL`, default `gemini-2.5-flash`, called over REST from `summary.py`.
- **Input, not raw articles:** compact facts the pipeline already computed (market
  sentiment, breadth, top gainers and losers) plus the 8 newest headlines with their scores.
- **Output:** structured JSON (`responseSchema`): headline, 2–3 short paragraphs, up to 4
  key points. It is trimmed to the limits and validated against `summary.schema.json`.
- **Cadence:** at most one successful call per UTC day. The result is cached in
  `state.json` and reused by the hourly runs; a failed call is retried at the next run.
- **Fallback:** any error, quota limit or odd output keeps the template summary
  (`method: "template"`). A Gemini problem never blocks publishing.
- **Note:** Google may use free-tier prompts to improve its products. That's fine here,
  since the input is public news and computed metrics only.
- The card says when it was written by AI, with an "as of" time and source links.

### 3.5a TILT-ee chat relay

- The browser posts one message (optionally a widget picture and its data) to
  `/api/tiltee`, a Netlify Function (`web/netlify/functions/tiltee.mts`), which calls Gemini
  with the key kept in Netlify's environment. No history is sent or stored.
- Guards: same-site origin only, size caps (1,000 characters, 1.5 MB image, 8 KB data),
  per-visitor limits (6 a minute, 30 an hour, 80 a day) and a site-wide ceiling (30 a
  minute, 600 a day), both per function instance; a one-minute pause after an abusive
  message; a 20 s timeout; friendly fallbacks when Gemini's free quota is used up. The chat
  also spaces messages (3 s) and blocks instant repeats.
- Read and reply only: no tools are given to Gemini, and attached widget data is fenced as
  untrusted data. Web search is off (it would need Google's search-suggestion display).
- The system prompt (context about TILT.ai plus the rules) lives in
  `web/netlify/tiltee/prompt.ts`: the one place to change TILT-ee's behaviour.
- Cost: a call uses a tiny fraction of the Netlify Free plan's 300 monthly credits. If the
  credits ever ran out, Netlify pauses the site for the rest of the month; it never bills.

### 3.6 Sentiment: keep the Hugging Face model, run it locally

The current code calls `mrm8488/distilroberta-finetuned-financial-news-sentiment-analysis`
through the old Inference API. That endpoint no longer exists, and on the replacement
(Inference Providers) free accounts get **no** monthly credits, so every call would
need paid credits (checked on huggingface.co/docs/inference-providers/pricing, 2026-10-22).

The same model is small (~82M params, ~330 MB), so the pipeline downloads it once from
the HF Hub and runs it **inside the GitHub Actions runner** with `transformers` on CPU:

- Same model, same scores (`pos_hf`/`neg_hf`/`neu_hf` → `comp_hf`), averaged with VADER
  into `comp_avg` exactly as today.
- $0. No inference API, no credits, no rate limit. The weights are cached with `actions/cache`,
  so downloads happen only when the cache is cold.
- An hourly run scores ~50–150 new articles in seconds on CPU. The one-off backfill takes a
  few minutes.
- Installs CPU-only `torch` to keep the runner install small.

### 3.7 Data contracts (`api/v1`)

All files carry `schema_version`. Time series are **columnar** (parallel arrays), which is
about 3x smaller than arrays of objects and maps straight onto chart series. Dates are
ISO-8601 UTC. Numbers are rounded at export (prices to 8 significant figures, ratios to 4 dp).

The JSON Schemas in `schema/` are the source of truth; the examples below are abbreviated
(the schemas also carry `attribution` in meta, `price_source`/`articles_7d` per coin,
`actual` next to each coin's predictions, and `cost_bps`/`features` in strategies).

```
api/v1/
├── meta.json
├── market.json
├── coins/index.json
├── coins/{SYMBOL}.json
├── news/latest.json          # newest 200
├── news/index.json           # every stored article (180 days), compact (added in 1.1.0)
├── strategies.json
└── summary.json
```

**`meta.json`** (polled)
```json
{
  "schema_version": "1.0.0",
  "generated_at": "2026-10-22T05:07:41Z",
  "job": "hourly",
  "next_run_estimate": "2026-10-22T06:07:00Z",
  "pipeline_commit": "abc1234",
  "data_window": { "ohlcv_from": "2025-10-22", "ohlcv_to": "2026-10-22", "news_from": "2026-04-25" },
  "files": {
    "market.json":       { "etag": "9f1c…", "updated_at": "2026-10-22T05:07:41Z" },
    "coins/index.json":  { "etag": "77ab…", "updated_at": "2026-10-22T05:07:41Z" },
    "strategies.json":   { "etag": "13de…", "updated_at": "2026-10-22T00:21:10Z" }
  },
  "status": { "ok": true, "warnings": ["DOGE: no candle returned"] }
}
```

**`market.json`**
```json
{
  "schema_version": "1.0.0",
  "as_of": "2026-10-22T05:00:00Z",
  "sentiment": {
    "latest": 0.214, "label": "Greed", "change_24h": 0.031, "articles_24h": 87,
    "series": { "date": ["2026-10-20", "2026-10-21"], "market": [0.15, 0.18], "all_coins": [0.11, 0.17] }
  },
  "breadth": { "up_24h": 31, "down_24h": 19, "total": 50 },
  "top_gainers": [
    { "symbol": "SOL", "name": "Solana", "close": 182.4, "return_1d": 0.071, "sentiment": 0.38 }
  ],
  "top_losers": [ "…same shape…" ]
}
```
Fear/greed labels: compound ≤ −0.5 Extreme Fear, ≤ −0.05 Fear, < 0.05 Neutral, < 0.5 Greed, else Extreme Greed.

**`coins/index.json`**
```json
{
  "schema_version": "1.0.0",
  "as_of": "2026-10-22T05:00:00Z",
  "coins": [
    {
      "symbol": "BTC", "name": "Bitcoin", "rank": 1,
      "close": 67123.4, "return_1d": 0.012, "return_7d": -0.034,
      "volatility_14": 0.41, "sentiment": 0.12, "sentiment_label": "Greed",
      "signals": { "OLS": 1, "RIDGE": 1, "GBR": 0 },
      "sparkline_7d": [66100, 66500, 65900, 66800, 67000, 66900, 67123]
    }
  ]
}
```

**`coins/{SYMBOL}.json`**
```json
{
  "schema_version": "1.0.0",
  "symbol": "BTC", "name": "Bitcoin", "as_of": "2026-10-22T05:00:00Z",
  "ohlcv": {
    "date":   ["2026-10-21", "2026-10-22"],
    "open":   [66010.1, 66980.0], "high": [67400.0, 67300.2],
    "low":    [65800.5, 66700.0], "close": [66980.0, 67123.4],
    "volume_usd": [2.1e10, 6.4e9], "partial_last": true
  },
  "features": {
    "date": ["2026-10-21", "2026-10-22"],
    "return": [0.015, 0.002], "volatility_14": [0.40, 0.41], "momentum_14": [0.05, 0.04],
    "var_5": [-0.043, -0.044], "drawdown": [-0.08, -0.078], "sentiment": [0.10, 0.12]
  },
  "predictions": {
    "date": ["2026-10-21", "2026-10-22"],
    "target": "next_day_return",
    "OLS": [0.0011, 0.0009], "RIDGE": [0.0010, 0.0008], "GBR": [-0.0004, 0.0002]
  },
  "signals_latest": { "OLS": 1, "RIDGE": 1, "GBR": 0 },
  "news_ids": ["53812345", "53812001"]
}
```

**`news/latest.json`**
```json
{
  "schema_version": "1.0.0",
  "as_of": "2026-10-22T05:00:00Z",
  "articles": [
    {
      "id": "53812345",
      "title": "…",
      "snippet": "First ~240 chars of the body…",
      "url": "https://…",
      "source": "Decrypt",
      "provider": "gnews",
      "image_url": "https://…",
      "published_at": "2026-10-22T04:41:00Z",
      "symbols": ["BTC", "MARKET"],
      "is_macro": true,
      "sentiment": { "compound": 0.42, "pos": 0.12, "neg": 0.03, "neu": 0.85, "label": "Greed" }
    }
  ]
}
```

**`news/index.json`** (added in schema 1.1.0; additive, nothing else changed)

Every article in the store (up to 180 days), newest first, for news search and article pages.
Same fields as `news/latest.json` without `provider`, plus each model's compound score:
```json
{ "id": "53812345", "title": "…", "snippet": "…", "url": "https://…", "source": "Decrypt",
  "image_url": null, "published_at": "2026-10-22T04:41:00Z", "symbols": ["BTC"], "is_macro": false,
  "sentiment": { "compound": 0.42, "pos": 0.12, "neg": 0.03, "neu": 0.85,
                 "vader": 0.61, "hf": 0.23, "label": "Greed" } }
```
About 0.7 KB per article (roughly 2 MB, 0.6 MB gzipped, at 180 days of news).

**`strategies.json`** (daily job)
```json
{
  "schema_version": "1.0.0",
  "as_of": "2026-10-22T00:20:00Z",
  "train_window": { "from": "2025-10-22", "to": "2026-09-22" },
  "test_window":  { "from": "2026-09-23", "to": "2026-10-21" },
  "strategies": [
    {
      "id": "RIDGE", "label": "Ridge + sentiment filter",
      "metrics": { "ann_return": 0.18, "ann_vol": 0.52, "sharpe": 0.35, "sortino": 0.48, "max_drawdown": -0.27, "hit_rate": 0.53 },
      "model_fit": { "test_rmse": 0.031, "test_r2": 0.004 }
    }
  ],
  "equity_curves": { "date": ["2026-09-23"], "EW": [1.0], "OLS": [1.0], "RIDGE": [1.0], "GBR": [1.0] },
  "rolling": { "date": ["…"], "sharpe_30d": { "EW": ["…"] }, "vol_30d": { "EW": ["…"] } },
  "correlation": { "labels": ["EW", "OLS", "RIDGE", "GBR"], "matrix": [[1, 0.8, 0.8, 0.6]] },
  "current_signals": [ { "strategy": "RIDGE", "symbol": "BTC" } ],
  "disclaimer": "Backtested research output for display only. Not investment advice."
}
```

**`summary.json`**
```json
{
  "schema_version": "1.0.0",
  "as_of": "2026-10-22T05:00:00Z",
  "method": "gemini",
  "model": "gemini-flash-latest",
  "headline": "Sentiment edges into Greed as SOL leads gains",
  "paragraphs": ["Market sentiment rose to 0.21 (Greed) over 87 articles…"],
  "key_points": [
    { "text": "SOL +7.1% with the strongest coin sentiment (0.38)", "refs": ["coins/SOL.json"] }
  ],
  "sources": [ { "id": "53812345", "title": "…", "url": "…" } ]
}
```

Rules: additive changes bump the minor version, breaking changes bump the major and move
to `api/v2/`. The exporter validates every file with `jsonschema` before pushing, so an
invalid run fails in CI and the last good snapshot stays live.

### 3.8 Pipeline stages

```
                 ┌─ daily 00:41 UTC ─┐   ┌──── hourly :23 ────┐
                 ▼                   │   ▼                    │
1. UNIVERSE   CoinGecko /coins/markets (top 50 by mcap) → drop stablecoins/wrapped
              Kraken /AssetPairs (1 keyless call) → map BTC→XXBTZUSD, DOGE→XDGUSD…
              new coins join in the top 50; tracked coins stay while in the top 60;
              a coin with < 30 days of prices gets its 365-day history backfilled
                                     │
2. INGEST     prices  ─ hourly: CoinGecko /coins/markets (1 call, all coins) → snapshots.parquet
                      └ daily:  Kraken OHLC (listed coins) or CoinGecko 4-hour candles
                                aggregated to the UTC day (the rest) → ohlcv.parquet
              news    ─ GNews: 1 market query + 2 rotating coin queries, since the last cursor
                                → news.parquet (deduped by URL hash)
                                     │
3. TRANSFORM  features: returns, volume shocks, momentum, volatility, VaR, drawdown
              (every rolling window grouped by symbol)
              text: clean title + description, tag coins by symbol/name, macro words → MARKET
                                     │
4. SCORE      unscored articles only: VADER + lexicon, plus local distilroberta → comp_avg
                                     │
5. MODEL      daily only: next-day return target, walk-forward split,
              OLS / Ridge / GBR + sentiment filter → signals, equity curves, metrics
                                     │
6. SUMMARISE  daily, or after a big sentiment move: Gemini on computed facts + top
              headlines, with a template fallback
                                     │
7. EXPORT     api/v1/*.json → schema validation → data checks → push `data` branch
              (any failure: nothing is published, the last good snapshot stays live)
```

Each provider sits behind its own client in `sources/`. Swapping a provider changes one file.

### 3.9 Testing

| Layer | What it covers | When it runs |
|---|---|---|
| **Unit tests** (pytest, no network) | Per-symbol rolling windows (no cross-coin bleed), returns/drawdown vs hand-computed values. **No leakage:** next-day target, train dates < test dates, editing future rows can't change past predictions. Sharpe/Sortino/MDD on known series. Intraday → daily candle aggregation on UTC boundaries. Kraken symbol aliases (XBT→BTC, XDG→DOGE) and the stablecoin filter. News dedupe, coin tagging, fetch cursor. Lexicon overrides and VADER + HF averaging (HF model faked). Gemini fallback and rejection of made-up numbers. Store upsert is idempotent. | **Every PR** and push to `main` (`test.yml`, a required check), and locally with `pytest` |
| **Provider client tests** | One recorded response per endpoint in `tests/fixtures/`, replayed with `responses`. Covers parsing, CoinGecko's 401 range error, Kraken's `error` array, 429 backoff. | **Every PR**, part of the unit suite |
| **Offline end-to-end** (`@pytest.mark.e2e`) | Recorded prices for 6 coins plus recorded CoinGecko/GNews responses run through snapshot, news, scoring, model, checks and export in a temp folder. Checks every `api/v1` file exists and passes the schema. | **Manual only**: `pytest -m e2e` locally, or the `manual-checks.yml` workflow's Run button |
| **Live smoke test** (`@pytest.mark.live`) | Calls the real CoinGecko, Kraken and GNews APIs for 2 coins and checks the response shapes still match. A few calls per run. | **Manual only**: `pytest -m live` locally (keys from `.env`), or `manual-checks.yml` (keys from Actions secrets) |
| **Slow model test** (`@pytest.mark.slow`) | Loads the real distilroberta model and scores 3 headlines. | **Manual only**, with the e2e run |
| **Runtime data checks** (`checks.py`) | Prices > 0, high ≥ low, one row per coin per date, no gap over a few days, sentiment in [−1, 1]. | **Every pipeline run**. A failure blocks publishing. |

- `pytest.ini` deselects `e2e`, `live` and `slow` by default (`-m "not e2e and not live and not slow"`),
  so plain `pytest` and PR CI never hit the network or download the model.
- `manual-checks.yml` has only a `workflow_dispatch` trigger (no `schedule`), with a choice
  input: `e2e`, `live` or `both`. Nothing runs these on a timer.
- Frontend CI: `npm run build`, plus a check that the generated types still match `schema/`.

## 4. Free-tier guardrails

- **GitHub Actions:** public repo, standard runners, so minutes are free. Keep the repo public.
- **GitHub Pages:** soft limits of 100 GB bandwidth/month and 10 builds/hour. Hourly
  pushes stay well under both.
- **Netlify free:** deploys happen only on `main` code changes (`netlify.toml` `ignore`
  skips pipeline/docs-only commits). The free plan pauses rather than bills when it hits
  its limit, so it can't create charges. Check the current usage allowance on your
  account page.
- **CoinGecko / GNews / Kraken:** free plans only, with per-source call counters (3.3). The
  footer carries "Data provided by CoinGecko" and a news-source credit.
- **Hugging Face:** no inference API calls, only the model download.
- **Gemini:** free-tier key from AI Studio, no billing account attached (with no billing,
  it can't charge). ≤ ~9 calls/day, with a template fallback.
- No paid services, no card on file anywhere.

## 5. Phases

Each phase is one PR into `feat/live-data-platform`, and nothing merges to `main` without
your OK.

**Phase 1: Repo restructure** ✅ done
- React app moved to `web/`, CRA replaced by Vite, `netlify.toml` added. No visual change.

**Phase 2: Pipeline foundations**
- `pipeline/` package skeleton, `pyproject.toml`, `.env.example`, pytest config with the
  `e2e` / `live` / `slow` markers deselected by default.
- `sources/` clients (CoinGecko Demo, Kraken, GNews) with retries, backoff and call counters.
- `universe.py` mapping, `store.py` Parquet upsert, backfill command.
- Tests: client fixture tests, mapping, store idempotency.
- Done when `run --backfill` fills the store locally and `pytest` passes.

**Phase 3: Transform, score and model** ✅ done
- Port stage 2–3 from `fins3645_project` with the fixes: per-symbol rolling windows,
  next-day target, walk-forward split, title + description text.
- Sentiment with VADER + lexicon + the local distilroberta model.
- Metrics and strategies.
- Tests: features, no-leakage, metrics, candle aggregation, sentiment.

**Phase 4: Export and contracts** ✅ done
- `schema/` JSON Schemas, `export.py` writing `api/v1`, `checks.py`.
- The offline end-to-end test and `manual-checks.yml` (manual trigger only).
- Done when a manual e2e run produces valid files from fixtures.

**Phase 5: Automation and hosting**
- `pipeline.yml` with the hourly and daily crons, secrets, and the force-pushed `data` branch.
- `test.yml` for PR CI: `pipeline` and `web` jobs on every PR, required by the `main` ruleset.
- Enable GitHub Pages from the `data` branch (a repo setting you approve).
- Done after one manual live smoke test, then a day of scheduled runs with no failures.

**Phase 6: Frontend data layer**
- TanStack Query hooks, types generated from `schema/`, polling `meta.json`, "updated X ago".

**Phase 7: Dashboard and pages**
- react-grid-layout + ECharts panels replacing the PNGs.
- Coin, Strategies and News pages, with CoinGecko attribution in the footer.

**Phase 8: AI summary**
- Gemini in `summary.py` with the template fallback and number check, plus the summary card.

**Phase 9: Cleanup**
- Done: logos served from `web/public/brand/` (no Cloudinary), home background drawn in code,
  home-page previews use live data, React's default icons and the CRA manifest replaced,
  README rewritten, GitHub Actions moved to Node 24 versions, and Netlify redeploys of the same
  commit always build.
