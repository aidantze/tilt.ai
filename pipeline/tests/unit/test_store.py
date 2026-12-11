import pandas as pd

from tilt_pipeline.store import Store


def rows(*items):
    return pd.DataFrame(items, columns=["symbol", "date", "close"]).assign(
        date=lambda d: pd.to_datetime(d["date"]))


def test_upsert_is_idempotent(tmp_path):
    store = Store(tmp_path)
    df = rows(("BTC", "2026-12-01", 1.0), ("ETH", "2026-12-01", 2.0))
    first = store.upsert("ohlcv", df)
    second = store.upsert("ohlcv", df)
    assert (first.added, first.total) == (2, 2)
    assert (second.added, second.total) == (0, 2)
    pd.testing.assert_frame_equal(store.read("ohlcv"), df.sort_values(["symbol", "date"]).reset_index(drop=True))


def test_upsert_replaces_existing_keys_and_adds_new(tmp_path):
    store = Store(tmp_path)
    store.upsert("ohlcv", rows(("BTC", "2026-12-01", 1.0)))
    result = store.upsert("ohlcv", rows(("BTC", "2026-12-01", 1.5), ("BTC", "2026-12-02", 2.0)))
    out = store.read("ohlcv")
    assert (result.added, result.total) == (1, 2)
    assert out.loc[out["date"] == "2026-12-01", "close"].item() == 1.5


def test_empty_upsert_and_missing_table(tmp_path):
    store = Store(tmp_path)
    assert store.read("news").empty
    assert store.upsert("ohlcv", rows()).total == 0


def test_state_round_trip_and_run_log_is_capped(tmp_path):
    store = Store(tmp_path)
    store.write_state({"news_cursor": "2026-12-10T08:00:00+00:00"})
    for i in range(105):
        store.log_run({"job": "hourly", "n": i})
    state = store.read_state()
    assert state["news_cursor"] == "2026-12-10T08:00:00+00:00"
    assert len(state["runs"]) == 100 and state["runs"][-1]["n"] == 104
