"""Offline end-to-end run: recorded prices + recorded API responses -> every stage ->
api/v1 files that pass their schemas. Manual only: `pytest -m e2e`."""
import json
import shutil
from pathlib import Path

import pandas as pd
import pytest
import responses

from tilt_pipeline import checks, export, ingest, process
from tilt_pipeline.sources import coingecko, gnews
from tilt_pipeline.sources.gnews import ARTICLE_COLUMNS
from tilt_pipeline.store import Store

pytestmark = pytest.mark.e2e

E2E = Path(__file__).parent.parent / "fixtures" / "e2e"
NOW = pd.Timestamp("2026-12-11T01:07:00Z")
COINS = {"BTC": "Bitcoin", "ETH": "Ethereum", "XRP": "XRP", "SOL": "Solana", "BNB": "BNB"}
TONES = [("rallies to a fresh high as buyers return", 1), ("slumps as traders panic sell", -1),
         ("holds steady ahead of the weekend", 0), ("surges after strong ETF inflows", 1),
         ("plunges after an exchange hack", -1)]


def synthetic_news(days=20) -> pd.DataFrame:
    rows = []
    for d in range(days):
        for i, (sym, name) in enumerate(COINS.items()):
            text, _ = TONES[(d + i) % len(TONES)]
            ts = NOW - pd.Timedelta(days=d, hours=13 + i)
            aid = f"syn-{d}-{sym}"
            rows.append({c: None for c in ARTICLE_COLUMNS} | {
                "article_id": aid, "provider": "gnews", "title": f"{name} {text}",
                "description": f"Synthetic test article about {name}.",
                "url": f"https://example.test/{aid}", "published_at": ts,
                "source_name": "Example", "source_url": "https://example.test",
                "query": "test", "fetched_at": NOW})
    return pd.DataFrame(rows)


@responses.activate
def test_offline_daily_run_produces_valid_api(tmp_path, cg_client, kraken_client, gnews_client,
                                              fixture):
    store = Store(tmp_path / "store")
    for name in ("universe", "ohlcv"):
        shutil.copy(E2E / f"{name}.parquet", store.path(name))
    store.write("news", synthetic_news())
    store.write_state({"news_cursor": (NOW - pd.Timedelta(days=1)).isoformat()})

    responses.get(f"{coingecko.BASE_URL}/coins/markets", json=fixture("coingecko_markets.json"))
    responses.get(f"{gnews.BASE_URL}/search", json=fixture("gnews_search.json"))
    clients = ingest.Clients(coingecko=cg_client, kraken=kraken_client, gnews=gnews_client)
    universe = ingest.load_universe(store)

    snap, _ = ingest.snapshot_markets(store, clients, universe, now=NOW.to_pydatetime())
    assert snap.rows_added == 6
    news = ingest.fetch_news(store, clients, universe, now=NOW.to_pydatetime())
    assert not news.warnings and news.rows_added > 0

    assert process.score_news(store, use_hf=False).rows_total == len(store.read("news"))
    model = process.run_model(store)
    assert not model.warnings

    result = checks.check_store(store, now=NOW)
    assert result.ok, result.errors

    out = tmp_path / "site"
    meta = export.export(store, out, job="daily", warnings=result.warnings, now=NOW)
    api = out / export.API_PATH
    expected = {"market.json", "coins/index.json", "news/latest.json", "news/index.json", "strategies.json",
                "summary.json", *(f"coins/{s}.json" for s in [*COINS, "LEO"])}
    assert set(meta["files"]) == expected

    # what's on disk matches meta and passes the schemas
    docs = {}
    for name, info in meta["files"].items():
        text = (api / name).read_text()
        assert export.etag(text) == info["etag"]
        docs[name] = json.loads(text)
    docs["meta.json"] = json.loads((api / "meta.json").read_text())
    export.validate(docs)

    index = docs["coins/index.json"]["coins"]
    assert [c["symbol"] for c in index][:2] == ["BTC", "ETH"]
    assert all(set(c["signals"]) == {"OLS", "RIDGE", "GBR"} for c in index)
    assert docs["coins/BTC.json"]["ohlcv"]["partial_last"] is True
    assert docs["strategies.json"]["test_window"]["to"] == "2026-12-09"
    assert len(docs["news/latest.json"]["articles"]) > 50
    assert docs["summary.json"]["method"] == "template"

    # a second export with no new model run keeps strategies.json's updated_at
    later = export.export(store, out, job="hourly", now=NOW + pd.Timedelta(hours=1))
    assert later["files"]["strategies.json"] == meta["files"]["strategies.json"]
    assert later["files"]["market.json"]["updated_at"] != meta["files"]["market.json"]["updated_at"]
