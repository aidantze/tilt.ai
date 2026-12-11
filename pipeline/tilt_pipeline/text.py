"""News text: cleaning, spam filtering, and tagging articles with coins and MARKET.

Ported from fins3645_project/stage1_2.py with these changes:
- works on title + description (free news sources don't return article bodies)
- an article can be tagged with several coins (the old loop kept only the last match)
- coin names that are ordinary English words ("Near", "Sui", "Sky") only match when
  capitalised, and tickers match as whole upper-case words or $TICKER
- every article comes from a crypto query, so one with no coin match is market news
"""
from __future__ import annotations

import html
import re

import pandas as pd

MACRO_KEYWORDS = [
    "regulation", "sec", "Federal Reserve", "interest rate", "inflation",
    "cpi", "monetary policy", "crypto ban", "bitcoin etf", "institutional",
    "lawsuit", "stablecoin regulation", "cbdc", "financial system",
    "BlackRock", "crisis", "us Treasury", "debt ceiling", "volatility",
    "crypto market crash", "exchange failures", "quantitative tightening",
]

SPAM_PHRASES = [
    "Are You Chasing New Coins?",
    "Click here to discover new altcoins",
    "Be the first to buy",
    "Make quick crypto profits",
    "1000x gains",
]

# Other names people use for a coin
COIN_ALIASES = {
    "ETH": ["Ether"],
    "XRP": ["Ripple"],
    "BNB": ["Binance Coin"],
    "DOGE": ["Doge"],
    "AVAX": ["Avalanche"],
    "TRX": ["Tron"],
    "LINK": ["Chainlink"],
    "MATIC": ["Polygon"],
    "NEAR": ["NEAR"],
    "BCH": ["BCH"],
}

# Names/tickers that are everyday words: match only when capitalised exactly
COMMON_WORDS = {
    "near", "sui", "sky", "pump", "rain", "aster", "gram", "m", "link", "uni", "one", "ondo",
    "cronos", "quant", "pepe", "aave", "algorand", "tron", "stellar", "morpho", "sonic",
    "jupiter", "story", "core", "flow", "mantle", "ether", "doge", "just", "venice token",
}
# Tickers too short or ambiguous to match on their own
SKIP_TICKERS = {"M", "CC", "U", "ONE", "SKY", "RAIN", "PUMP", "JST", "BTW", "GRAM", "NEAR", "SUI"}

MARKET = "MARKET"

_MACRO_RE = re.compile(
    r"\b(" + "|".join(re.escape(k) for k in MACRO_KEYWORDS) + r")\b", re.IGNORECASE
)
_SPAM_RE = re.compile("|".join(re.escape(p) for p in SPAM_PHRASES), re.IGNORECASE)
_TAGS_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")
_PAREN_RE = re.compile(r"\s*\(([^)]*)\)")
_TRUNCATION_RE = re.compile(r"\s*\.\.\.\s*\[\d+ chars\]\s*$")  # GNews "... [1862 chars]"


def clean_text(text) -> str:
    """Strip HTML, entities, truncation markers and extra whitespace. Keeps case,
    punctuation and stopwords, which VADER needs."""
    if not isinstance(text, str):
        return ""
    text = html.unescape(_TAGS_RE.sub(" ", text))
    text = _TRUNCATION_RE.sub("", text)
    return _SPACE_RE.sub(" ", text).strip()


def article_text(title, description) -> str:
    title, description = clean_text(title), clean_text(description)
    if title and description and not title.endswith((".", "!", "?")):
        title += "."
    return f"{title} {description}".strip()


def is_spam(text: str) -> bool:
    return bool(_SPAM_RE.search(text))


def is_macro(text: str) -> bool:
    return bool(_MACRO_RE.search(text))


def coin_names(name: str) -> list[str]:
    """CoinGecko name variants: "Gram (prev. Toncoin)" -> ["Gram", "Toncoin"],
    "NEAR Protocol" -> ["NEAR Protocol"]."""
    names = [_PAREN_RE.sub("", name).strip()]
    for inner in _PAREN_RE.findall(name):
        inner = re.sub(r"^(prev(iously)?\.?|formerly)\s+", "", inner.strip(), flags=re.IGNORECASE)
        if inner:
            names.append(inner)
    return [n for n in names if n]


def coin_patterns(universe: pd.DataFrame) -> dict[str, re.Pattern]:
    """One regex per coin, matching its name, aliases or ticker."""
    patterns = {}
    for row in universe.itertuples():
        parts = []
        for name in [*coin_names(row.name), *COIN_ALIASES.get(row.symbol, [])]:
            words = r"[\s-]+".join(re.escape(w) for w in name.split())
            if name.lower() in COMMON_WORDS:
                parts.append(rf"(?-i:\b{words}\b)")  # case-sensitive
            else:
                parts.append(rf"\b{words}\b")
        sym = row.symbol
        if sym not in SKIP_TICKERS and len(sym) >= 3:
            parts.append(rf"(?-i:(?<![A-Za-z0-9])\$?{re.escape(sym)}(?![A-Za-z0-9]))")
        elif sym not in {"M", "U"}:
            parts.append(rf"(?-i:\${re.escape(sym)}\b)")  # $SUI, $NEAR only
        patterns[sym] = re.compile("|".join(parts), re.IGNORECASE)
    return patterns


def tag_articles(news: pd.DataFrame, universe: pd.DataFrame) -> pd.DataFrame:
    """One row per (article, symbol). Spam is dropped. MARKET covers macro articles and
    crypto articles that mention no tracked coin."""
    patterns = coin_patterns(universe)
    rows = []
    for art in news.itertuples():
        text = article_text(art.title, art.description)
        if not text or is_spam(text):
            continue
        coins = [sym for sym, pat in patterns.items() if pat.search(text)]
        macro = is_macro(text)
        for sym in coins:
            rows.append((art.article_id, sym, macro))
        if macro or not coins:
            rows.append((art.article_id, MARKET, macro))
    return pd.DataFrame(rows, columns=["article_id", "symbol", "is_macro"])
