"""Article sentiment: VADER with the custom lexicon, averaged with the Hugging Face
financial-news model run locally (no inference API, no credits).

Ported from fins3645_project/stage3_4.py with these changes:
- VADER scores the raw headline + description; the old code scored lemmatised text
  with stopwords removed, which deleted negations ("not bullish" read as bullish)
- multi-word lexicon terms (buy_the_dip, all_time_high...) are joined in the text first,
  so they can match; before, more than half of the custom lexicon never fired
- the HF model runs in-process with transformers instead of the retired HF API
"""
from __future__ import annotations

import logging
import re
from functools import lru_cache

import numpy as np
import pandas as pd

from .lexicon import custom_words
from .text import article_text

log = logging.getLogger(__name__)

HF_MODEL = "mrm8488/distilroberta-finetuned-financial-news-sentiment-analysis"

SENTIMENT_COLUMNS = [
    "article_id", "pos_vr", "neg_vr", "neu_vr", "comp_vr",
    "pos_hf", "neg_hf", "neu_hf", "comp_hf", "comp_avg", "hf_model",
]

# compound score thresholds for labels (same scale as VADER's compound)
LABELS = [(-0.5, "Extreme Fear"), (-0.05, "Fear"), (0.05, "Neutral"), (0.5, "Greed")]


def label_for(score: float) -> str:
    if score is None or np.isnan(score):
        return "Neutral"
    for upper, label in LABELS:
        if score <= upper if label != "Neutral" else score < upper:
            return label
    return "Extreme Greed"


class VaderScorer:
    def __init__(self, extra_words: dict[str, float] | None = None):
        from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

        words = {**custom_words, **(extra_words or {})}
        self.analyzer = SentimentIntensityAnalyzer()
        self.analyzer.lexicon.update(words)
        # "all time high" / "all-time high" -> all_time_high
        phrases = sorted((w for w in words if "_" in w), key=len, reverse=True)
        self._phrases = [
            (re.compile(r"\b" + r"[\s\-_]+".join(map(re.escape, p.split("_"))) + r"\b",
                        re.IGNORECASE), p)
            for p in phrases
        ]

    def join_phrases(self, text: str) -> str:
        for pattern, token in self._phrases:
            text = pattern.sub(token, text)
        return text

    def score(self, text: str) -> tuple[float, float, float, float]:
        s = self.analyzer.polarity_scores(self.join_phrases(text))
        return s["pos"], s["neg"], s["neu"], s["compound"]


class HFScorer:
    """Local transformers pipeline. Returns None scores if transformers isn't installed."""

    def __init__(self, model: str = HF_MODEL, token: str | None = None, batch_size: int = 32):
        self.model_name = model
        self.batch_size = batch_size
        self._pipe = _load_pipeline(model, token or None)

    @property
    def available(self) -> bool:
        return self._pipe is not None

    def score(self, texts: list[str]) -> list[tuple[float, float, float] | None]:
        if not self.available or not texts:
            return [None] * len(texts)
        out = self._pipe(texts, batch_size=self.batch_size, truncation=True, max_length=512,
                         top_k=None)
        results = []
        for labels in out:
            probs = {d["label"].lower(): float(d["score"]) for d in labels}
            results.append((probs.get("positive", 0.0), probs.get("negative", 0.0),
                            probs.get("neutral", 0.0)))
        return results


@lru_cache(maxsize=2)
def _load_pipeline(model: str, token: str | None):
    try:
        from transformers import pipeline
    except ImportError:
        log.warning("transformers not installed: sentiment uses VADER only")
        return None
    try:
        return pipeline("text-classification", model=model, token=token, device=-1)
    except Exception as exc:  # noqa: BLE001 - download/network problems shouldn't stop the run
        log.warning("Could not load %s (%s): sentiment uses VADER only", model, type(exc).__name__)
        return None


def compound_from_probs(pos: float, neg: float, neu: float) -> float:
    return (pos - neg) / (pos + neg + neu + 1e-6)


def score_articles(news: pd.DataFrame, vader: VaderScorer, hf: HFScorer | None) -> pd.DataFrame:
    """Score each article; comp_avg averages VADER and HF compounds (VADER alone if HF is
    unavailable), as in the original pipeline."""
    if news.empty:
        return pd.DataFrame(columns=SENTIMENT_COLUMNS)
    texts = [article_text(t, d) for t, d in zip(news["title"], news["description"])]
    vr = [vader.score(t) for t in texts]
    hf_scores = hf.score(texts) if hf is not None else [None] * len(texts)

    rows = []
    for aid, v, h in zip(news["article_id"], vr, hf_scores):
        comp_hf = compound_from_probs(*h) if h else np.nan
        comp_avg = float(np.mean([v[3], comp_hf])) if h else v[3]
        rows.append([aid, *v, *(h or (np.nan,) * 3), comp_hf, comp_avg,
                     hf.model_name if (h and hf) else None])
    return pd.DataFrame(rows, columns=SENTIMENT_COLUMNS)


def daily_sentiment(tags: pd.DataFrame, sentiment: pd.DataFrame,
                    news: pd.DataFrame) -> pd.DataFrame:
    """Mean comp_avg per (symbol, UTC day), including MARKET, with article counts."""
    if tags.empty or sentiment.empty:
        return pd.DataFrame(columns=["symbol", "date", "sentiment", "n_articles"])
    dates = news[["article_id", "published_at"]].copy()
    dates["date"] = pd.to_datetime(dates["published_at"], utc=True).dt.tz_convert(None).dt.normalize()
    df = tags.merge(sentiment[["article_id", "comp_avg"]], on="article_id") \
             .merge(dates[["article_id", "date"]], on="article_id")
    return (df.groupby(["symbol", "date"])
              .agg(sentiment=("comp_avg", "mean"), n_articles=("article_id", "nunique"))
              .reset_index())
