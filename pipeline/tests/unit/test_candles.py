import numpy as np
import pandas as pd

from tilt_pipeline import candles


def half_hour_candles(start: str, n: int, base: float = 100.0, freq: str = "30min") -> pd.DataFrame:
    # close times start + one interval, + two intervals, ...
    step = pd.Timedelta(freq)
    ts = pd.date_range(pd.Timestamp(start, tz="UTC") + step, periods=n, freq=freq)
    prices = base + np.arange(n, dtype=float)
    return pd.DataFrame({"ts": ts, "open": prices, "high": prices + 0.5, "low": prices - 0.5,
                         "close": prices + 0.25})


def test_aggregates_a_full_utc_day():
    df = half_hour_candles("2026-12-09", 48)  # 00:30 on the 9th .. 00:00 on the 10th
    out = candles.aggregate_intraday_to_daily(df, today=pd.Timestamp("2026-12-11", tz="UTC"))
    assert len(out) == 1
    day = out.iloc[0]
    assert day["date"] == pd.Timestamp("2026-12-09")
    assert day["open"] == 100.0                 # first candle's open
    assert day["close"] == 147.25               # candle closing at midnight belongs to the 9th
    assert day["high"] == 147.5 and day["low"] == 99.5


def test_incomplete_days_and_today_are_dropped():
    df = half_hour_candles("2026-12-09", 48 + 20)  # full 9th, partial 10th
    out = candles.aggregate_intraday_to_daily(df, today=pd.Timestamp("2026-12-10", tz="UTC"))
    assert list(out["date"]) == [pd.Timestamp("2026-12-09")]
    out = candles.aggregate_intraday_to_daily(df, today=pd.Timestamp("2026-12-09", tz="UTC"))
    assert out.empty


def test_kraken_volume_in_usd_uses_vwap():
    raw = pd.DataFrame({"date": [pd.Timestamp("2026-12-09")], "open": [1.0], "high": [2.0],
                        "low": [0.5], "close": [1.5], "vwap": [1.2], "volume": [1000.0], "trades": [5]})
    out = candles.from_kraken("BTC", raw)
    assert list(out.columns) == candles.OHLCV_COLUMNS
    assert out.iloc[0]["usd_volume"] == 1200.0 and out.iloc[0]["source"] == "kraken"


def test_coingecko_history_has_close_only():
    raw = pd.DataFrame({"date": [pd.Timestamp("2026-12-09")], "close": [50.0], "usd_volume": [500.0],
                        "market_cap": [1e9]})
    out = candles.from_coingecko_history("HYPE", raw)
    row = out.iloc[0]
    assert np.isnan(row["open"]) and row["crypto_volume"] == 10.0
    assert row["source"] == "coingecko_close"


def test_four_hour_candles_and_partial_coverage():
    df = half_hour_candles("2026-12-08", 6 * 3, freq="4h")   # 8th, 9th, 10th
    df = df[df["ts"] != pd.Timestamp("2026-12-08T08:00", tz="UTC")]  # 5 of 6 on the 8th: ok
    df = df[~df["ts"].between(pd.Timestamp("2026-12-09T04:00", tz="UTC"),
                              pd.Timestamp("2026-12-09T12:00", tz="UTC"))]  # 3 of 6: dropped
    out = candles.aggregate_intraday_to_daily(df, today=pd.Timestamp("2026-12-11", tz="UTC"))
    assert list(out["date"]) == [pd.Timestamp("2026-12-08"), pd.Timestamp("2026-12-10")]
    assert out.iloc[1]["close"] == df["close"].iloc[-1]
