"""Next-day return models (OLS, Ridge, gradient boosting) with a walk-forward split.

Ported from fins3645_project/stage3_4.py with these fixes:
- walk-forward instead of a shuffled train_test_split: every prediction for day D comes
  from a model trained only on rows whose target was known by D's close
- the target is the next day's return (see features.py)
- linear models standardise their inputs; raw price levels are no longer features
- the sentiment filter only blocks a signal when there was news and it was negative;
  the old rule (invest only if sentiment > 0.05) meant "never invest" on days with no
  articles, which with a 30-day news history is most days
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .features import MODEL_FEATURES, TARGET

MODELS = ("OLS", "RIDGE", "GBR")
SENTIMENT_THRESHOLD = 0.05


def make_model(name: str, random_state: int = 42):
    if name == "OLS":
        return make_pipeline(StandardScaler(), LinearRegression())
    if name == "RIDGE":
        return make_pipeline(StandardScaler(), Ridge(alpha=10.0))
    if name == "GBR":
        return GradientBoostingRegressor(n_estimators=150, max_depth=3, learning_rate=0.05,
                                         subsample=0.8, random_state=random_state)
    raise ValueError(name)


@dataclass(frozen=True)
class WalkForward:
    min_train_days: int = 120  # first test day needs this many days of history
    retrain_every: int = 7     # refit weekly; predictions in between reuse the last fit


def walk_forward_predict(features: pd.DataFrame, cfg: WalkForward = WalkForward(),
                         models: tuple[str, ...] = MODELS,
                         feature_cols: list[str] = MODEL_FEATURES) -> pd.DataFrame:
    """Out-of-sample predictions for every (symbol, date) after the first training window,
    including the latest date, whose target isn't known yet (the live signal)."""
    usable = features.dropna(subset=feature_cols).copy()
    dates = np.sort(usable["date"].unique())
    if len(dates) <= cfg.min_train_days:
        return pd.DataFrame(columns=["symbol", "date", TARGET, *models])

    out = []
    for start in range(cfg.min_train_days, len(dates), cfg.retrain_every):
        block = dates[start:start + cfg.retrain_every]
        # rows dated before the block have targets that resolve by the block's first close
        train = usable[(usable["date"] < block[0]) & usable[TARGET].notna()]
        test = usable[usable["date"].isin(block)]
        preds = test[["symbol", "date", TARGET]].copy()
        for name in models:
            model = make_model(name).fit(train[feature_cols], train[TARGET])
            preds[name] = model.predict(test[feature_cols])
        out.append(preds)
    return pd.concat(out, ignore_index=True)


def signals(predictions: pd.DataFrame, features: pd.DataFrame,
            threshold: float = SENTIMENT_THRESHOLD, models: tuple[str, ...] = MODELS
            ) -> pd.DataFrame:
    """1 = hold the coin for the next day: predicted return > 0, unless that day's coin
    news was negative (sentiment below -threshold)."""
    df = predictions.merge(features[["symbol", "date", "sentiment", "n_articles"]],
                           on=["symbol", "date"], how="left")
    bad_news = (df["n_articles"].fillna(0) > 0) & (df["sentiment"].fillna(0) < -threshold)
    for name in models:
        df[f"signal_{name}"] = ((df[name] > 0) & ~bad_news).astype(int)
    return df


def fit_quality(predictions: pd.DataFrame, models: tuple[str, ...] = MODELS) -> dict:
    """Out-of-sample RMSE, R² (vs predicting 0) and directional accuracy per model."""
    known = predictions.dropna(subset=[TARGET])
    y = known[TARGET].to_numpy()
    result = {}
    for name in models:
        p = known[name].to_numpy()
        sse = float(np.sum((y - p) ** 2))
        result[name] = {
            "test_rmse": float(np.sqrt(sse / len(y))) if len(y) else None,
            "test_r2": 1 - sse / float(np.sum(y ** 2)) if len(y) and np.any(y) else None,
            "direction_accuracy": float(np.mean(np.sign(p) == np.sign(y))) if len(y) else None,
        }
    return result
