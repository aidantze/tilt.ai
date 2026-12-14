"""One article per story, so a headline syndicated to many papers counts once in sentiment.

Same rule as the website (web/src/lib/news.ts, dedupeArticles): the same headline, ignoring
case, accents and punctuation, within 3 days is a duplicate. The copy kept is the one from the
most trusted source, then one with a picture, then the earliest.
"""
from __future__ import annotations

import re
import unicodedata

import pandas as pd

TRUSTED_SOURCES = [
    "reuters", "bloomberg", "financial times", "wall street journal", "associated press", "cnbc",
    "fortune", "forbes", "coindesk", "the block", "decrypt", "bitcoin magazine", "cointelegraph",
    "the economic times", "livemint", "crypto news",
]
WINDOW = pd.Timedelta(days=3)


def title_key(title) -> str:
    if not isinstance(title, str):
        return ""
    text = unicodedata.normalize("NFKD", title.lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def trust_rank(source) -> int:
    s = source.lower() if isinstance(source, str) else ""
    return next((i for i, t in enumerate(TRUSTED_SOURCES) if t in s), len(TRUSTED_SOURCES))


def dedupe_articles(news: pd.DataFrame) -> pd.DataFrame:
    """`news` without duplicate stories; row order and columns are kept."""
    if news.empty or "title" not in news:
        return news
    df = pd.DataFrame({
        "key": news["title"].map(title_key),
        "at": pd.to_datetime(news["published_at"], utc=True),
        "rank": news["source_name"].map(trust_rank) if "source_name" in news else len(TRUSTED_SOURCES),
        "no_image": ~news["image_url"].map(lambda u: isinstance(u, str) and bool(u))
        if "image_url" in news else True,
    }, index=news.index)
    # an article with no usable title is never treated as a copy of another
    blank = df["key"] == ""
    df.loc[blank, "key"] = [f"\0{i}" for i in range(blank.sum())]
    df = df.sort_values(["key", "at"], kind="stable")
    # a story is a run of same-title articles with no gap longer than the window
    new_story = (df["key"] != df["key"].shift()) | (df["at"] - df["at"].shift() > WINDOW)
    df["story"] = new_story.cumsum()
    best = df.sort_values(["story", "rank", "no_image", "at"], kind="stable") \
             .groupby("story").head(1).index
    return news[news.index.isin(best)]
