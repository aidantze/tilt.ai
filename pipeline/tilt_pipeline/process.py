"""Stages 3–5: tag and score news, build features, run the walk-forward models.

Writes these store tables:
- sentiment  per-article scores (only new articles are scored; the model is slow-ish)
- tags       (article_id, symbol, is_macro), rebuilt each run since the universe changes
- daily_sentiment  mean sentiment per (symbol or MARKET, day)
- features   per (symbol, date) features and next-day target
- predictions  walk-forward predictions and signals
- strategy_returns  daily portfolio returns per strategy
and `model` in state.json: windows, metrics, fit quality.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

import pandas as pd

from . import features as feats
from . import model, strategies
from .dedupe import dedupe_articles
from .ingest import StepResult, load_universe
from .sentiment import HFScorer, VaderScorer, daily_sentiment, score_articles
from .store import Store
from .text import tag_articles

log = logging.getLogger(__name__)


def score_news(store: Store, hf_token: str = "", use_hf: bool = True,
               rescore: bool = False) -> StepResult:
    result = StepResult("score_news")
    news = store.read("news")
    if news.empty:
        return result
    done = store.read("sentiment")
    if not rescore and not done.empty:
        news_to_score = news[~news["article_id"].isin(done["article_id"])]
    else:
        news_to_score, done = news, pd.DataFrame()
    if not news_to_score.empty:
        hf = HFScorer(token=hf_token) if use_hf else None
        if hf is not None and not hf.available:
            result.warnings.append("HF model unavailable: VADER only")
        scored = score_articles(news_to_score, VaderScorer(), hf)
        up = store.upsert("sentiment", scored)
        result.rows_added = up.added
    sentiment = store.read("sentiment")
    sentiment = sentiment[sentiment["article_id"].isin(news["article_id"])]
    store.write("sentiment", sentiment)
    result.rows_total = len(sentiment)

    tags = tag_articles(news, load_universe(store))
    store.write("tags", tags)
    # syndicated copies of one story count once in the daily averages
    daily = daily_sentiment(tags, sentiment, dedupe_articles(news))
    # keep aggregates for days whose articles have been pruned (see ingest.prune_news)
    old = store.read("daily_sentiment")
    if not old.empty:
        first = pd.to_datetime(news["published_at"], utc=True).min().tz_convert(None).normalize()
        daily = pd.concat([old[pd.to_datetime(old["date"]) < first], daily], ignore_index=True)
    store.write("daily_sentiment", daily)
    return result


def run_model(store: Store, cfg: model.WalkForward | None = None) -> StepResult:
    cfg = cfg or model.WalkForward()
    result = StepResult("model")
    ohlcv = store.read("ohlcv")
    universe = store.read("universe")
    if not universe.empty and not ohlcv.empty:
        # coins that left the top N keep their history in the store (in case they come
        # back) but are left out of features, training and strategies
        ohlcv = ohlcv[ohlcv["symbol"].isin(universe["symbol"])]
    if ohlcv.empty:
        result.warnings.append("no price data")
        return result
    f = feats.build_features(ohlcv, store.read("daily_sentiment"))
    store.write("features", f)

    preds = model.walk_forward_predict(f, cfg)
    if preds.empty:
        result.warnings.append(f"need more than {cfg.min_train_days} days of history")
        return result
    sig = model.signals(preds, f)
    store.write("predictions", sig)
    returns = strategies.daily_returns(sig)
    store.write("strategy_returns", returns.reset_index())

    tested = sig.dropna(subset=[feats.TARGET])["date"]
    state = store.read_state()
    state["model"] = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "target": "next_day_return",
        "features": feats.MODEL_FEATURES,
        "walk_forward": {"min_train_days": cfg.min_train_days,
                         "retrain_every": cfg.retrain_every},
        "train_window": {"from": str(f["date"].min().date()),
                         "to": str((tested.min() - pd.Timedelta(days=1)).date())},
        "test_window": {"from": str(tested.min().date()), "to": str(tested.max().date())},
        "signal_date": str(sig["date"].max().date()),
        "cost_bps": strategies.COST_BPS,
        "metrics": strategies.summarise(returns),
        "fit": model.fit_quality(sig),
    }
    store.write_state(state)
    result.rows_added, result.rows_total = len(sig), len(sig)
    return result
