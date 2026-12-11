"""Turning provider price data into one daily OHLCV row per coin per UTC day."""
from __future__ import annotations

import numpy as np
import pandas as pd

OHLCV_COLUMNS = [
    "symbol", "date", "open", "high", "low", "close", "usd_volume", "crypto_volume", "source",
]

# Share of a day's candles that must be present (e.g. 5 of 6 four-hour candles)
MIN_DAY_COVERAGE = 0.8


def aggregate_intraday_to_daily(
    candles: pd.DataFrame, today: pd.Timestamp, min_coverage: float = MIN_DAY_COVERAGE
) -> pd.DataFrame:
    """Intraday candles (ts = close time, UTC) -> daily OHLC for completed UTC days.

    Works for any candle size (30-minute, 4-hour); the size is read from the data.
    A candle closing at 00:00 on day D+1 covers the end of day D, so each candle
    belongs to the day of (close time - 1 ms).
    """
    if candles.empty:
        return pd.DataFrame(columns=["date", "open", "high", "low", "close"])
    df = candles.sort_values("ts").copy()
    spacing = df["ts"].diff().median()
    per_day = round(pd.Timedelta(days=1) / spacing) if pd.notna(spacing) and spacing else 1
    min_candles = max(1, int(per_day * min_coverage))
    df["date"] = (df["ts"] - pd.Timedelta(milliseconds=1)).dt.tz_convert(None).dt.normalize()
    daily = df.groupby("date").agg(
        open=("open", "first"), high=("high", "max"), low=("low", "min"),
        close=("close", "last"), n=("close", "size"),
    )
    daily = daily[(daily["n"] >= min_candles) & (daily.index < today.tz_localize(None).normalize())]
    return daily.drop(columns="n").reset_index()


def from_kraken(symbol: str, df: pd.DataFrame) -> pd.DataFrame:
    out = df[["date", "open", "high", "low", "close"]].copy()
    out["usd_volume"] = df["volume"] * df["vwap"]
    out["crypto_volume"] = df["volume"]
    return _finish(out, symbol, "kraken")


def from_coingecko_history(symbol: str, df: pd.DataFrame) -> pd.DataFrame:
    """Close/volume only: CoinGecko's free plan has no daily OHLC for past days."""
    out = df[["date", "close", "usd_volume"]].copy()
    out["open"] = out["high"] = out["low"] = np.nan
    out["crypto_volume"] = out["usd_volume"] / out["close"]
    return _finish(out, symbol, "coingecko_close")


def from_coingecko_intraday(symbol: str, daily: pd.DataFrame, usd_volume: float | None) -> pd.DataFrame:
    out = daily.copy()
    out["usd_volume"] = usd_volume if usd_volume is not None else np.nan
    out["crypto_volume"] = out["usd_volume"] / out["close"]
    return _finish(out, symbol, "coingecko_ohlc")


def _finish(df: pd.DataFrame, symbol: str, source: str) -> pd.DataFrame:
    df = df.copy()
    df["symbol"] = symbol
    df["source"] = source
    df["date"] = pd.to_datetime(df["date"]).dt.normalize()
    for col in ["open", "high", "low", "close", "usd_volume", "crypto_volume"]:
        df[col] = df[col].astype(float)
    return df[OHLCV_COLUMNS]
