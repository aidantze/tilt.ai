import numpy as np
import pandas as pd

from tilt_pipeline import process
from tilt_pipeline.model import WalkForward
from tilt_pipeline.store import Store


def seed_store(tmp_path, days=90):
    store = Store(tmp_path)
    rng = np.random.default_rng(3)
    dates = pd.date_range("2026-09-01", periods=days)
    rows = []
    for sym in ("BTC", "ETH"):
        close = 100 * np.exp(np.cumsum(rng.normal(0, 0.03, days)))
        rows += [{"symbol": sym, "date": d, "open": np.nan, "high": np.nan, "low": np.nan,
                  "close": c, "usd_volume": rng.uniform(1e6, 2e6), "crypto_volume": np.nan,
                  "source": "kraken"} for d, c in zip(dates, close)]
    store.write("ohlcv", pd.DataFrame(rows))
    store.write("universe", pd.DataFrame({"symbol": ["BTC", "ETH"], "name": ["Bitcoin", "Ethereum"]}))
    store.write("news", pd.DataFrame({
        "article_id": ["a", "b"], "title": ["Bitcoin rally extends", "Ethereum hack drains funds"],
        "description": ["Bulls in control", "Losses mount"],
        "published_at": pd.to_datetime(["2026-11-20T10:00Z", "2026-11-21T10:00Z"])}))
    return store


def test_score_then_model_end_to_end(tmp_path):
    store = seed_store(tmp_path)
    r = process.score_news(store, use_hf=False)
    assert (r.rows_added, r.rows_total) == (2, 2)
    assert process.score_news(store, use_hf=False).rows_added == 0  # already scored
    daily = store.read("daily_sentiment").set_index("symbol")
    assert daily.loc["BTC", "sentiment"] > 0 > daily.loc["ETH", "sentiment"]

    m = process.run_model(store, WalkForward(min_train_days=40, retrain_every=10))
    assert not m.warnings
    state = store.read_state()["model"]
    assert set(state["metrics"]) == {"EW", "OLS", "RIDGE", "GBR"}
    assert state["test_window"]["from"] > state["train_window"]["to"]
    assert state["signal_date"] == "2026-11-29"
    preds = store.read("predictions")
    assert {"signal_OLS", "signal_RIDGE", "signal_GBR"} <= set(preds.columns)


def test_model_warns_without_enough_history(tmp_path):
    store = seed_store(tmp_path, days=50)
    assert process.run_model(store).warnings
