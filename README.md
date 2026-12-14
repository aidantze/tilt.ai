# TILT.ai

A crypto market research dashboard. TILT.ai collects prices and news for the 50 largest
coins every hour, scores the news for sentiment, runs simple research models, and shows it
all in a customisable dashboard with an AI assistant, TILT-ee.

**Live site:** https://tiltai.netlify.app
**Data API:** https://aidantze.github.io/tilt.ai/api/v1/meta.json

> TILT.ai only displays information. It is a prototype: accounts and logins are simulated,
> and nothing on it is investment advice. Past performance is not a reliable indicator of
> future performance.

## What it does

- **Prices:** daily OHLCV history and live prices for the top 50 coins (Kraken, CoinGecko),
  with returns, volatility, Sharpe, drawdown and candlestick charts.
- **News sentiment:** hourly crypto headlines (GNews), each scored from −1 to +1 by VADER
  and a Hugging Face financial-news model, rolled up into a fear and greed reading.
- **Strategies:** linear regression, ridge and gradient boosting models predict each coin's
  next-day return, tested walk-forward against an equal-weight benchmark.
- **Dashboard:** drag-and-drop widgets that can be resized, configured, downloaded (PNG,
  CSV, JSON) and shown full screen.
- **TILT-ee:** a Gemini-powered chat assistant that explains the data and summarises any
  widget, plus a daily AI-written market summary. It never gives advice.

## How it works

```
GitHub Actions (hourly + daily)          GitHub Pages                 Netlify
┌──────────────────────────────┐   ┌──────────────────────┐   ┌──────────────────────────┐
│ pipeline/ (Python)           │   │ data branch          │   │ web/ (React + Vite)      │
│ ingest → score → model →     │──▶│ api/v1/*.json        │◀──│ fetches the JSON API     │
│ export JSON                  │   │ (static, cached CDN) │   │ /api/tiltee → Gemini     │
└──────────────────────────────┘   └──────────────────────┘   │ scheduled functions ─────┼─▶ starts the pipeline
        ▲  Kraken · CoinGecko · GNews · Hugging Face · Gemini   └──────────────────────────┘
```

- The **pipeline** runs in GitHub Actions. A Netlify scheduled function starts it every hour
  (GitHub's own schedule is a backup). Each run restores its Parquet store from the `data`
  branch, updates it, checks the data, and force-pushes a fresh snapshot of the JSON API.
  If anything fails, nothing is published and the site keeps the last good data.
- The **website** is a static React app on Netlify that reads that JSON. The only server
  code is two small Netlify Functions: the TILT-ee chat relay (keeps the Gemini key off the
  browser) and the pipeline scheduler.
- Everything runs on free plans. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the
  design, data sources, limits and costs.

## Repository layout

| Path | What's there |
|---|---|
| `pipeline/` | Python 3.12 package `tilt_pipeline`: ingest, sentiment, features, models, export. See [pipeline/README.md](pipeline/README.md). |
| `schema/` | JSON Schemas for every API file. The pipeline validates against them; the web app's types are generated from them. |
| `web/` | The React app (Vite, TypeScript, Tailwind, TanStack Query, ECharts). |
| `web/netlify/` | Netlify Functions: `tiltee` (chat relay) and `pipeline-hourly` / `pipeline-daily` (scheduler). |
| `.github/workflows/` | `pipeline.yml` (data runs), `test.yml` (PR checks), `manual-checks.yml`. |
| `docs/` | [ARCHITECTURE.md](docs/ARCHITECTURE.md) (design) and [FRONTEND_PLAN.md](docs/FRONTEND_PLAN.md) (UI plan and owner setup steps). |

## Running locally

### Website

Needs Node 22.

```sh
cd web
npm install
npm run dev          # http://localhost:3000, reads the live data API
```

| Command | Does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run types` | Regenerate `src/api/types.gen.ts` from `schema/` (`types:check` verifies it) |
| `npm run build` | Production build to `web/build/` |

TILT-ee needs the Netlify Functions, so it only answers on Netlify (or with `netlify dev`);
on the plain Vite server it shows a friendly "can't reach" message.

### Pipeline

Needs Python 3.12 and free API keys (CoinGecko Demo, GNews). Full instructions, including
where to get each key, are in [pipeline/README.md](pipeline/README.md).

```sh
cd pipeline
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev,hf]"
cp .env.example .env                       # add your keys
.venv/bin/python -m tilt_pipeline backfill # first load
.venv/bin/python -m tilt_pipeline export   # write the JSON API locally
.venv/bin/pytest                           # tests (no network)
```

## Deployment and settings

Secrets never live in the code. Where each one goes:

| Name | Where | Used for |
|---|---|---|
| `COINGECKO_DEMO_API_KEY`, `GNEWS_API_KEY`, `HF_TOKEN`, `GEMINI_API_KEY` | GitHub → Actions secrets | The pipeline |
| `TILT_GEMINI_SUMMARY` = `1` | GitHub → Actions variables | Turns on the daily AI summary |
| `GEMINI_API_KEY` (optional `GEMINI_MODEL`) | Netlify environment (Functions) | TILT-ee chat |
| `PIPELINE_DISPATCH_TOKEN` | Netlify environment (Functions, Production) | Scheduler: fine-grained GitHub token, this repo only, Actions read/write |

Gemini should be used with a free-tier key (no billing on the Google project). Step-by-step
setup is in [docs/FRONTEND_PLAN.md](docs/FRONTEND_PLAN.md).

Netlify deploys `main` automatically (settings in `netlify.toml`) and skips builds when
nothing under `web/` changed. Pull requests get a deploy preview, and the `test.yml`
checks (pipeline tests, schema types, web type check, tests and build) must pass.

## Authors & Acknowledgements

This project began as part of an academic FinTech project course at UNSW, FINS3645.
Inspired by techniques in financial NLP, signal processing and econometrics, all crypto
feature engineering using hybrid market and news data was written by myself, with various
parts taken from or inspired by Dr Alex Dickerson, lecturer in charge and developer of the
Python for portfolio optimisation library.

Price data from [CoinGecko](https://www.coingecko.com) and Kraken; news via
[GNews](https://gnews.io). Articles belong to their publishers.

## License

MIT License: feel free to use and adapt for educational or research purposes. See [LICENSE](LICENSE).
