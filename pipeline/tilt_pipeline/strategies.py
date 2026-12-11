"""Strategy returns and performance metrics from the walk-forward signals.

Each strategy splits its money equally across all coins and holds a coin for the next
day when its signal is 1 (otherwise that share sits in cash), as in the original
project. EW (equal weight, always invested) is the benchmark.

Changes from fins3645_project/stage3_4.py: metrics only cover out-of-sample days, a
trading cost is charged when a signal changes (10 bps by default; the old backtest was
free), and hit rate is added.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from .features import TARGET
from .model import MODELS

DAYS_PER_YEAR = 365
COST_BPS = 10.0


def daily_returns(sig: pd.DataFrame, models: tuple[str, ...] = MODELS,
                  cost_bps: float = COST_BPS) -> pd.DataFrame:
    """Portfolio return per date (the return earned from that date's close to the next)."""
    df = sig.dropna(subset=[TARGET]).sort_values(["symbol", "date"]).copy()
    out = pd.DataFrame({"EW": df.groupby("date")[TARGET].mean()})
    for name in models:
        s = df[f"signal_{name}"]
        turnover = (s - s.groupby(df["symbol"]).shift(1).fillna(0)).abs()
        df[f"_r_{name}"] = s * df[TARGET] - turnover * cost_bps / 1e4
        out[name] = df.groupby("date")[f"_r_{name}"].mean()
    return out.sort_index()


def metrics(returns: pd.Series) -> dict:
    r = returns.dropna()
    if r.empty:
        return {}
    ann_ret = r.mean() * DAYS_PER_YEAR
    ann_vol = r.std() * np.sqrt(DAYS_PER_YEAR)
    downside = r[r < 0].std() * np.sqrt(DAYS_PER_YEAR)
    wealth = (1 + r).cumprod()
    return {
        "total_return": float(wealth.iloc[-1] - 1),
        "ann_return": float(ann_ret),
        "ann_vol": float(ann_vol),
        "sharpe": float(ann_ret / ann_vol) if ann_vol > 0 else None,
        "sortino": float(ann_ret / downside) if downside and downside > 0 else None,
        "max_drawdown": float((wealth / wealth.cummax() - 1).min()),
        "hit_rate": float((r > 0).mean()),
        "days": len(r),
    }


def equity_curves(returns: pd.DataFrame) -> pd.DataFrame:
    return (1 + returns.fillna(0)).cumprod()


def rolling_stats(returns: pd.DataFrame, window: int = 30) -> dict[str, pd.DataFrame]:
    mean = returns.rolling(window).mean() * DAYS_PER_YEAR
    vol = returns.rolling(window).std() * np.sqrt(DAYS_PER_YEAR)
    return {"sharpe": mean / vol.where(vol > 0), "vol": vol}


def summarise(returns: pd.DataFrame) -> dict[str, dict]:
    return {col: metrics(returns[col]) for col in returns.columns}
