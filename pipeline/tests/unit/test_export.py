import json

import numpy as np
import pandas as pd
import pytest

from tilt_pipeline import checks, export, process
from tilt_pipeline.model import WalkForward

NOW = pd.Timestamp("2026-11-30T05:30:00Z")


@pytest.fixture
def store(tmp_path):
    from tests.unit.test_process import seed_store
    s = seed_store(tmp_path / "store")  # BTC + ETH, 2026-09-01 .. 2026-11-29
    s.write("universe", s.read("universe").assign(
        rank=[1, 2], coingecko_id=["bitcoin", "ethereum"], kraken_pair=["XXBTZUSD", None]))
    s.write("news", s.read("news").assign(url=["https://a.test/1", "https://a.test/2"],
                                          source_name="Test", image_url=None))
    process.score_news(s, use_hf=False)
    process.run_model(s, WalkForward(min_train_days=40, retrain_every=10))
    return s


def test_rounding_helpers():
    assert export.price(123456.789123) == 123456.79
    assert export.price(0.000012345678912) == 0.000012345679
    assert export.price(float("nan")) is None and export.price(None) is None
    assert export.ratio(0.123456) == 0.1235 and export.ratio(np.inf) is None
    assert export.iso(pd.Timestamp("2026-01-02 03:04:05")) == "2026-01-02T03:04:05Z"


def test_export_writes_valid_files_and_meta(store, tmp_path):
    meta = export.export(store, tmp_path / "site", now=NOW)
    api = tmp_path / "site" / export.API_PATH
    assert set(meta["files"]) == {"market.json", "coins/index.json", "news/latest.json",
                                  "news/index.json", "strategies.json", "summary.json",
                                  "coins/BTC.json", "coins/ETH.json"}
    for name, info in meta["files"].items():
        assert export.etag((api / name).read_text()) == info["etag"]
    idx = json.loads((api / "coins/index.json").read_text())["coins"]
    assert [c["price_source"] for c in idx] == ["kraken", "coingecko"]
    assert not any(p.name.startswith(".v1-") for p in api.parent.iterdir())
    assert meta["next_run_estimate"] == "2026-11-30T06:23:00Z"
    assert "Data provided by CoinGecko" in meta["attribution"][0]
    index = json.loads((api / "news/index.json").read_text())["articles"]
    latest = json.loads((api / "news/latest.json").read_text())["articles"]
    assert {a["id"] for a in latest} <= {a["id"] for a in index}
    by_id = {a["id"]: a for a in index}
    for a in latest:  # the index carries the same snippet and scores as latest.json
        assert by_id[a["id"]]["snippet"] == a["snippet"]
        assert {k: by_id[a["id"]]["sentiment"][k] for k in a["sentiment"]} == a["sentiment"]
    assert all(len(a["snippet"]) <= export.SNIPPET_CHARS for a in index)


def test_invalid_document_blocks_publishing_and_keeps_old_files(store, tmp_path, monkeypatch):
    out = tmp_path / "site"
    export.export(store, out, now=NOW)
    before = (out / export.API_PATH / "market.json").read_text()

    real = export.market
    def broken(*args):
        doc = real(*args)
        doc["breadth"]["up_24h"] = "lots"  # wrong type
        return doc
    monkeypatch.setattr(export, "market", broken)
    with pytest.raises(export.ExportError, match="schema validation failed"):
        export.export(store, out, now=NOW + pd.Timedelta(hours=1))
    assert (out / export.API_PATH / "market.json").read_text() == before


def test_checks_pass_then_catch_bad_prices(store):
    assert checks.check_store(store, now=NOW).ok
    o = store.read("ohlcv")
    o.loc[0, "close"] = -1
    o = pd.concat([o, o.tail(1)])  # duplicate row
    store.write("ohlcv", o)
    errors = checks.check_store(store, now=NOW).errors
    assert any("non-positive close" in e for e in errors)
    assert any("one row per coin" in e for e in errors)


def test_checks_flag_stale_data_and_gaps(store):
    assert any("days old" in e for e in checks.check_store(store, now=NOW + pd.Timedelta(days=6)).errors)
    o = store.read("ohlcv")
    o = o[~((o["symbol"] == "ETH") & o["date"].between("2026-11-10", "2026-11-15"))]
    store.write("ohlcv", o)
    res = checks.check_store(store, now=NOW)
    assert res.ok and any(w.startswith("ETH: gap of 7 days") for w in res.warnings)
