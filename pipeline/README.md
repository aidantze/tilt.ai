# tilt.ai pipeline

Collects crypto prices and news into a local Parquet store. Later phases add features,
sentiment, models and the JSON export for the web app. See `../docs/ARCHITECTURE.md`.

## Setup

```sh
cd pipeline
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev]"
cp .env.example .env   # then paste your keys into .env
```

| Variable | Needed for | Where to get it |
|---|---|---|
| `COINGECKO_DEMO_API_KEY` | prices, coin list | coingecko.com → Developer Dashboard → Demo → Add New Key |
| `GNEWS_API_KEY` | news | gnews.io → Dashboard |
| `HF_TOKEN` | optional, model downloads (Phase 3) | huggingface.co/settings/tokens (Read) |
| `GEMINI_API_KEY` | AI summary (Phase 8) | aistudio.google.com/api-keys |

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

# Incremental updates (what the scheduled jobs will run)
.venv/bin/python -m tilt_pipeline ingest --job hourly
.venv/bin/python -m tilt_pipeline ingest --job daily
```

Data lands in `pipeline/data/store/` (gitignored): `universe`, `ohlcv`, `snapshots` and
`news` Parquet tables, plus `state.json` with the news cursor and a log of recent runs
(rows added, calls per provider, warnings).

`ohlcv.source` says where each daily row came from:
- `kraken`: full daily candle from Kraken
- `coingecko_close`: backfilled close and volume only (CoinGecko's free plan has no daily OHLC history)
- `coingecko_ohlc`: candle built from CoinGecko 30-minute candles (new days, coins not on Kraken)

## Tests

```sh
.venv/bin/pytest            # unit tests, no network (also what PR CI runs)
.venv/bin/pytest -m live    # manual: real API calls for 2 coins, keys from .env
.venv/bin/ruff check .
```
