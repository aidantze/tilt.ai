"""Runtime data checks, run before every export. Errors block publishing (the last good
files stay live); warnings are published in meta.json's status."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone

import pandas as pd

from .store import Store

MAX_STALE_DAYS = 3   # newest daily candle may be at most this old
MAX_GAP_DAYS = 3     # missing days inside a coin's recent history -> warning
GAP_LOOKBACK_DAYS = 90


@dataclass
class CheckResult:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


class ChecksFailed(RuntimeError):
    def __init__(self, result: CheckResult):
        super().__init__("data checks failed: " + "; ".join(result.errors))
        self.result = result


def check_store(store: Store, now: datetime | None = None) -> CheckResult:
    now = pd.Timestamp(now or datetime.now(timezone.utc))
    today = (now.tz_convert(None) if now.tzinfo else now).normalize()
    res = CheckResult()

    universe = store.read("universe")
    if universe.empty:
        res.errors.append("universe is empty")
    elif universe["symbol"].duplicated().any():
        res.errors.append("universe has duplicate symbols")

    o = store.read("ohlcv")
    if o.empty:
        res.errors.append("no daily prices")
        return res
    if (o["close"] <= 0).any() or o["close"].isna().any():
        bad = sorted(o[(o["close"] <= 0) | o["close"].isna()]["symbol"].unique())
        res.errors.append(f"missing or non-positive close: {', '.join(bad[:10])}")
    hl = o.dropna(subset=["high", "low"])
    if (hl["high"] < hl["low"]).any():
        res.errors.append(f"high < low in {int((hl['high'] < hl['low']).sum())} rows")
    if o.duplicated(["symbol", "date"]).any():
        res.errors.append("more than one row per coin per date")
    newest = o["date"].max()
    if (today - newest).days > MAX_STALE_DAYS:
        res.errors.append(f"newest daily candle is {newest.date()}, over {MAX_STALE_DAYS} days old")

    recent = o[o["date"] >= today - pd.Timedelta(days=GAP_LOOKBACK_DAYS)]
    for sym, g in recent.groupby("symbol"):
        gaps = g["date"].sort_values().diff().dt.days.max()
        if pd.notna(gaps) and gaps > MAX_GAP_DAYS:
            res.warnings.append(f"{sym}: gap of {int(gaps)} days in recent prices")
        if (today - g["date"].max()).days > MAX_STALE_DAYS:
            res.warnings.append(f"{sym}: no candle since {g['date'].max().date()}")

    s = store.read("sentiment")
    if not s.empty:
        for c in ("comp_vr", "comp_hf", "comp_avg"):
            v = s[c].dropna()
            if ((v < -1) | (v > 1)).any():
                res.errors.append(f"sentiment {c} outside [-1, 1]")
    news = store.read("news")
    if not news.empty and news["article_id"].duplicated().any():
        res.errors.append("duplicate news article ids")
    return res
