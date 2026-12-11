"""Daily per-coin features and the next-day target.

Ported from fins3645_project/stage1_2.py (stage 2) with these fixes:
- every rolling window and shift is computed within one coin; the old code rolled
  across the boundary between coins for volume shocks and momentum
- the target is the NEXT day's return; the old target was the same day's return, and
  `strev_weekly` was a copy of it, so the model could read the answer from its inputs
- `return_2w` / `return_4w` were 2- and 4-*day* changes; now 14 and 28 days
- raw price and volume levels are not model features (they differ by orders of magnitude
  between coins); only scale-free features are used
- open/high/low are not needed, so CoinGecko close-only history works the same as Kraken

A feature on date D uses data up to and including D's close. The target on date D is
the return from D's close to D+1's close.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

TARGET = "target_next_return"

MODEL_FEATURES = [
    "return", "strev_weekly", "return_14d", "return_28d",
    "usd_v_7d", "usd_v_14d", "momentum_14", "volatility_14", "var_5", "drawdown",
    "sentiment", "market_sentiment",
]


def _by_coin(df: pd.DataFrame, col: str):
    return df.groupby("symbol", sort=False)[col]


def _rolling(df: pd.DataFrame, col: str, window: int, min_periods: int | None = None):
    return _by_coin(df, col).rolling(window, min_periods=min_periods or window)


def build_features(ohlcv: pd.DataFrame, daily_sentiment: pd.DataFrame | None = None
                   ) -> pd.DataFrame:
    """ohlcv (symbol, date, close, usd_volume, ...) -> one row per (symbol, date)."""
    df = ohlcv.sort_values(["symbol", "date"]).reset_index(drop=True).copy()
    close = _by_coin(df, "close")

    df["return"] = close.pct_change().clip(-1, 2)
    df["log_return"] = np.log1p(df["return"]).clip(-2, 2)
    df["strev_weekly"] = close.pct_change(7)
    df["return_14d"] = close.pct_change(14)
    df["return_28d"] = close.pct_change(28)

    log_vol = np.log(df["usd_volume"].where(df["usd_volume"] > 0))
    df["_log_vol"] = log_vol
    for m in (7, 14):
        prior_mean = _by_coin(df, "usd_volume").transform(
            lambda s, m=m: s.shift(1).rolling(m, min_periods=m).mean())
        df[f"usd_v_{m}d"] = log_vol - np.log(prior_mean.where(prior_mean > 0))

    # momentum: 14-day return ending a week ago (skips the most recent week)
    df["momentum_14"] = _by_coin(df, "log_return").transform(
        lambda s: np.exp(s.shift(7).rolling(14, min_periods=14).sum()) - 1.0)
    df["volatility_14"] = _rolling(df, "log_return", 14).std().droplevel(0) * np.sqrt(365.0)
    df["var_5"] = _rolling(df, "log_return", 30, 20).quantile(0.05).droplevel(0)

    wealth = _by_coin(df, "return").transform(lambda s: (1 + s.fillna(0)).cumprod())
    peak = wealth.groupby(df["symbol"], sort=False).cummax()
    df["drawdown"] = wealth / peak - 1

    df[TARGET] = _by_coin(df, "return").shift(-1)

    df = _add_sentiment(df, daily_sentiment)
    df = df.drop(columns="_log_vol").replace([np.inf, -np.inf], np.nan)
    return df


def _add_sentiment(df: pd.DataFrame, daily: pd.DataFrame | None) -> pd.DataFrame:
    """Coin and market sentiment for each day; 0 (neutral) on days with no articles."""
    df["sentiment"], df["market_sentiment"], df["n_articles"] = 0.0, 0.0, 0
    if daily is None or daily.empty:
        return df
    daily = daily.assign(date=pd.to_datetime(daily["date"]))
    coin = daily[daily["symbol"] != "MARKET"][["symbol", "date", "sentiment", "n_articles"]]
    market = daily[daily["symbol"] == "MARKET"][["date", "sentiment"]] \
        .rename(columns={"sentiment": "market_sentiment"})
    df = df.drop(columns=["sentiment", "market_sentiment", "n_articles"])
    df = df.merge(coin, on=["symbol", "date"], how="left").merge(market, on="date", how="left")
    df["sentiment"] = df["sentiment"].fillna(0.0)
    df["market_sentiment"] = df["market_sentiment"].fillna(0.0)
    df["n_articles"] = df["n_articles"].fillna(0).astype(int)
    return df
