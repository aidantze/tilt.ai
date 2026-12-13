# tilt.ai pipeline

Collects crypto prices and news into a Parquet store, scores news sentiment, builds
features, runs the walk-forward models and strategies, and exports the static JSON API the
web app reads (`api/v1/`). Runs hourly and daily in GitHub Actions. See
`../docs/ARCHITECTURE.md`.

## Setup

```sh
cd pipeline
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev,hf]"   # hf = local sentiment model (torch); drop it for VADER only
cp .env.example .env   # then paste your keys into .env
```

| Variable | Needed for | Where to get it |
|---|---|---|
| `COINGECKO_DEMO_API_KEY` | prices, coin list | coingecko.com → Developer Dashboard → Demo → Add New Key |
| `GNEWS_API_KEY` | news | gnews.io → Dashboard |
| `HF_TOKEN` | optional, faster model downloads | huggingface.co/settings/tokens (Read) |
| `GEMINI_API_KEY` | daily AI summary (only with `TILT_GEMINI_SUMMARY=1`) | aistudio.google.com/api-keys |

Kraken needs no key. Without a CoinGecko key the pipeline falls back to CoinGecko's
keyless API, which is limited to ~5 calls/min and much slower.

Check your keys (prints only set/missing and ok/failed, never the values; uses 1 GNews request):

```sh
.venv/bin/python -m tilt_pipeline check-keys
```

## Running

```sh
# First load: coin list, 365 days of daily prices, 30 days of news (~35 GNews requests)
.venv/bin/python -m tilt_pipeline backfill

# Incremental updates (what the scheduled jobs run)
.venv/bin/python -m tilt_pipeline ingest --job hourly
.venv/bin/python -m tilt_pipeline ingest --job daily

# Check the store and write the JSON API (also the last step of every ingest run)
.venv/bin/python -m tilt_pipeline export            # --out DIR to write elsewhere

# Rescore news and rerun the model on stored data (no API calls)
.venv/bin/python -m tilt_pipeline process            # add --no-hf for VADER only
```

Hourly runs score new articles. Daily runs also rebuild features and rerun the
walk-forward models (about 80 s on a laptop). The first run downloads the Hugging Face
sentiment model (~330 MB, cached in `~/.cache/huggingface`); inference runs locally on the
CPU, so it never uses HF credits.

Data lands in `pipeline/data/store/` (gitignored): `universe`, `ohlcv`, `snapshots` and
`news` Parquet tables from ingest; `sentiment`, `tags`, `daily_sentiment`, `features`,
`predictions` and `strategy_returns` from processing; and `state.json` with the news
cursor, the latest model results and a log of recent runs.

### Model

- **Target:** next-day return (close to close). Features on day D only use data up to D's close.
- **Features:** 1/7/14/28-day returns, volume shocks, momentum (skipping the latest week),
  14-day volatility, 5% VaR, drawdown, coin and market sentiment. All rolling windows are per coin.
- **Walk-forward:** the first 120 days train the models; after that they are refit weekly on
  everything before the week they predict.
- **Signal:** hold a coin tomorrow if the predicted return is above 0, unless that day's coin
  news was negative (sentiment below -0.05).
- **Strategies:** equal split across coins, cash when not held, 10 bps cost per change;
  EW (always hold everything) is the benchmark. Metrics cover out-of-sample days only.

`ohlcv.source` says where each daily row came from:
- `kraken`: full daily candle from Kraken
- `coingecko_close`: backfilled close and volume only (CoinGecko's free plan has no daily OHLC history)
- `coingecko_ohlc`: candle built from CoinGecko 4-hour candles (new days, coins not on Kraken)

## Tests

```sh
.venv/bin/pytest            # unit tests, no network (also what PR CI runs)
.venv/bin/pytest -m live    # manual: real API calls for 2 coins, keys from .env
.venv/bin/pytest -m slow    # manual: loads the real HF sentiment model
.venv/bin/pytest -m e2e     # manual: every stage offline on recorded data -> valid api/v1
.venv/bin/ruff check .
```

The same manual checks can run on GitHub from **Actions → Manual checks → Run workflow**
(choose `e2e`, `live` or `both`). That workflow has no schedule. The live option reads
`COINGECKO_DEMO_API_KEY` and `GNEWS_API_KEY` from the repo's Actions secrets.

## Output (`api/v1`)

Every ingest run ends with `checks.py` (prices > 0, high ≥ low, one row per coin per day,
fresh data, sentiment in [-1, 1]) and then `export.py`, which writes
`data/site/api/v1/` (gitignored): `meta.json`, `market.json`, `coins/index.json`,
`coins/{SYMBOL}.json`, `news/latest.json`, `news/index.json` (every stored article, for
search and article pages), `strategies.json` and `summary.json`.

- Every file is validated against `schema/*.schema.json` before anything is replaced; a
  failed check or invalid file leaves the previous files untouched.
- `meta.json` lists each file's etag. A file whose content didn't change keeps its old
  `updated_at`, so the frontend only refetches what changed.
- `summary.json` is written by Gemini once a day when `TILT_GEMINI_SUMMARY=1` and a key is
  set (cached and reused by the hourly runs); otherwise, or if Gemini fails, it's a template
  built from the computed numbers.

## Automation (GitHub Actions)

- `.github/workflows/pipeline.yml` runs `ingest --job hourly` at :23 every hour and
  `ingest --job daily` at 00:41 UTC, plus a manual Run button (hourly, daily or backfill).
  Schedules only run once the workflow is on `main`.
- A Netlify scheduled function also starts it at the same times (GitHub's schedule is
  unreliable). Automatic runs skip themselves if that slot already ran
  (`scripts/should_run.py`).
- Each run restores the store from the `data` branch, runs the pipeline, and if checks and
  export pass, force-pushes a single snapshot commit (`store/` + `api/v1/`) back to `data`
  with `scripts/data_branch.sh`. A failed run pushes nothing. Each run's store is also kept
  as a 14-day artifact for rollback.
- GitHub Pages serves the `data` branch, so the site reads
  `https://aidantze.github.io/tilt.ai/api/v1/meta.json`.
- `.github/workflows/test.yml` runs on every PR and push to `main`: `pipeline` (ruff + unit
  tests) and `web` (`npm ci && npm run build`). No secrets, no network. Both are meant to be
  required checks in the `main` ruleset.
- News is kept in full for 180 days, then only as daily sentiment averages. The article body
  excerpt isn't stored, since `data` (like the whole repo) is public.

```sh
scripts/data_branch.sh restore   # pull the live store from the data branch into data/store
scripts/data_branch.sh publish   # push data/store + data/site/api to the data branch
```

## Coin list

The daily job refreshes the coin list from CoinGecko's market-cap ranking (after removing
stablecoins, wrapped/staked tokens and tokenised real-world assets). A new coin joins once
it is in the top 50; a coin already tracked stays until it falls out of the top 60, so coins
near the cut-off don't flip in and out daily. The list is usually 50–55 coins.

Any coin with under 30 days of prices (for example one that just joined) gets its 365-day
history backfilled in the same run, without overwriting candles already stored. Coins that
leave keep their history in the store, but are left out of features, the model and the API.
