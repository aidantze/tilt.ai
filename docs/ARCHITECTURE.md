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
| External calls | CoinDesk Data API (OHLCV, top list, news) and the **Hugging Face Inference API** (sentiment) | The old `api-inference.huggingface.co` endpoint is gone, and free HF accounts no longer get monthly credits, so this call would now cost money. See 3.6. |

Fixed constraints: spend nothing, Netlify stays on the free plan at its current domain,
and the product is display-only (no trading, no accounts that hold money). External APIs
are kept to a short list of exceptions:

| Service | Used for | Free? |
|---|---|---|
| CoinDesk Data API | OHLCV, top list, news | "Personal" plan: free, non-commercial, **capped lifetime calls** (see 3.3) |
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

### F. Browser-only: frontend calls CoinDesk directly and scores sentiment in JS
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
 CoinDesk API ──▶│ Actions cron ─▶ pipeline/ (Python)                             │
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
│   │   ├── ingest.py    # CoinDesk client: top list, OHLCV, news (incremental)
│   │   ├── features.py  # stage 2 OHLCV features (grouping fixed)
│   │   ├── text.py      # cleaning, tokenising, common words
│   │   ├── sentiment.py # VADER + custom lexicon + local distilroberta (transformers)
│   │   ├── model.py     # OLS / Ridge / GBR, walk-forward, next-day target
│   │   ├── metrics.py   # Sharpe, Sortino, MDD, rolling vol, correlations
│   │   ├── summary.py   # Gemini summary, template fallback
│   │   ├── export.py    # writes api/v1/*.json, validates against schema/
│   │   └── store.py     # read/write Parquet store
│   ├── lexicon/vader_custom_lexicon.py
│   ├── cli.py           # `python -m tilt_pipeline run --job hourly|daily`
│   └── pyproject.toml
├── schema/              # JSON Schema: single source of truth for both sides
├── .github/workflows/pipeline.yml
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
  CoinDesk `ID`), `sentiment.parquet` (per article scores), `coins.parquet` (universe).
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
| `hourly` | `7 * * * *` | Fetch news since the last article ID (1 call). Fetch latest prices for all tracked coins in **one** multi-instrument call (`index/cc/v1/latest/tick?instruments=BTC-USD,ETH-USD,…`, to confirm in step 2). Score new articles. Rebuild `market`, `news`, `coins/*`, `meta`. | News is the fastest-moving input. Costs about 2 calls per run. |
| `daily` | `20 0 * * *` | Everything in hourly, plus the closed daily candle per coin (`limit=2`), refresh of the coin universe (top list), stage-2 features, model retrain (walk-forward), strategies, metrics and the Gemini summary. | Daily candles close at 00:00 UTC. Retraining more often adds nothing. |
| `workflow_dispatch` | manual | Either job, plus `--backfill N` for first load. | Bootstrap, debugging. |

- `concurrency: pipeline` so runs never overlap.
- Each run takes about 2–4 min (most of it installing dependencies and the cached sentiment
  model). On a public repo the minutes are free.
- `COINDESK_API_KEY`, `HF_TOKEN` (optional, faster model download) and `GEMINI_API_KEY`
  live in **GitHub Actions secrets**, never in code.

**CoinDesk call budget.** The free "Personal" plan (checked on
developers.coindesk.com/pricing, 2026-10-22) is non-commercial, allows 365 days of
daily history, 7 days of hourly and 1 hour of minute data, and has **capped lifetime
calls**: a fixed total that never resets. The page doesn't publish the cap. Your account
dashboard shows it. That changes the design from "poll often" to "spend calls carefully":

| Item | Calls |
|---|---|
| One-off backfill: top list + 50 coins × 365 days + ~6 months of news pages | ~250 |
| Daily: top list + 50 closed candles | ~51/day |
| Hourly: 1 news page + 1 multi-coin price call | ~48/day |
| **Steady state** | **~100/day ≈ 3k/month ≈ 36k/year** |

The pipeline records calls used in `meta.json` and stops calling CoinDesk below a
configurable floor, so the site keeps serving the last good snapshot instead of breaking.
Once the real cap is known, it decides the runway. If the cap is small, the fallbacks are:
track the top 20 coins instead of 50, refresh prices every 3h, or (with your OK, since
it's another API) get candles from a keyless public exchange endpoint and keep CoinDesk
for news only.
- **Frontend freshness:** the app polls `meta.json` every 5 min. If `generated_at` has
  changed, it refetches only the files whose `etag` changed. The UI shows "Updated 12 min ago".

### 3.4 Frontend stack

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

- **Model:** the current Gemini Flash (or Flash-Lite) model on the free tier, called from
  `summary.py` with the `google-genai` SDK.
- **Input, not raw articles:** a compact JSON of facts the pipeline already computed (market
  sentiment and change, fear/greed label, breadth, top movers, strategy signals) plus the
  ~20 highest-impact headlines with their scores. That keeps it to ~2–4k tokens per call.
- **Output:** structured JSON (`response_schema`) matching `summary.json`: headline,
  2–3 short paragraphs, key points that each cite the facts or article IDs they came from.
  The exporter checks that every number in the text appears in the input facts, and rejects
  the output if not.
- **Cadence:** once in the daily job, plus at most every 3h intraday *only when* market
  sentiment moved by more than a threshold. That's ≤ ~9 calls/day. The free-tier
  limits are set per project and shown in AI Studio (aistudio.google.com/rate-limit).
  Third-party reports in 2026 range from ~20 to ~1,500 requests/day for Flash, so the design
  stays under the low end.
- **Fallback:** if Gemini errors or hits its quota, the pipeline writes a template summary
  built from the same facts (`method: "template"`) and keeps going. A missing summary
  never fails the run.
- **Note:** Google may use free-tier prompts to improve its products. That's fine here,
  since the input is public news and computed metrics only.
- The card is labelled "AI-generated summary (Gemini)", with an "as of" time and source links.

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

```
api/v1/
├── meta.json
├── market.json
├── coins/index.json
├── coins/{SYMBOL}.json
├── news/latest.json          # newest 200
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
  "top_movers": [
    { "symbol": "SOL", "name": "Solana", "close": 182.4, "return_1d": 0.071, "sentiment": 0.38 }
  ]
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
      "url": "https://www.coindesk.com/…",
      "source": "CoinDesk",
      "image_url": "https://…",
      "published_at": "2026-10-22T04:41:00Z",
      "symbols": ["BTC", "MARKET"],
      "is_macro": true,
      "sentiment": { "compound": 0.42, "pos": 0.12, "neg": 0.03, "neu": 0.85, "label": "Greed" }
    }
  ]
}
```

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

## 4. Free-tier guardrails

- **GitHub Actions:** public repo, standard runners, so minutes are free. Keep the repo public.
- **GitHub Pages:** soft limits of 100 GB bandwidth/month and 10 builds/hour. Hourly
  pushes stay well under both.
- **Netlify free:** deploys happen only on `main` code changes (`netlify.toml` `ignore`
  skips pipeline/docs-only commits). The free plan pauses rather than bills when it hits
  its limit, so it can't create charges. Check the current usage allowance on your
  account page.
- **CoinDesk:** lifetime-capped Personal plan. Call counter plus a hard floor (3.3).
- **Hugging Face:** no inference API calls, only the model download.
- **Gemini:** free-tier key from AI Studio, no billing account attached (with no billing,
  it can't charge). ≤ ~9 calls/day, with a template fallback.
- No paid services, no card on file anywhere.

## 5. Build order (proposed PRs off this branch)

1. **Repo restructure:** move the React app to `web/`, migrate CRA → Vite, add `netlify.toml`. No visual change.
2. **Pipeline port:** `pipeline/` package from `fins3645_project`, HF model run locally,
   leakage and grouping fixes, CoinDesk call budget, Parquet store, JSON export + `schema/`. Runs locally with
   `python -m tilt_pipeline run --job daily --backfill 365`.
3. **Automation:** `.github/workflows/pipeline.yml` (hourly + daily cron, secrets,
   force-push `data` branch). Enable Pages from `data` (a repo setting you approve).
4. **Data layer in the app:** TanStack Query hooks + generated types + "updated X ago".
5. **Dashboard rebuild:** react-grid-layout + ECharts panels replacing the PNGs.
6. **Coin, Strategies and News pages**, then the Gemini summary (pipeline) and its card.
7. **Cleanup:** remove Cloudinary images and mock data, update the README.
