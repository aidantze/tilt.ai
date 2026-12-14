"""Stage 7: write the static JSON API (api/v1) the frontend reads.

Every file is built from the store, validated against schema/*.schema.json, and only
then swapped into place in one step. If anything fails, the previous files stay as they
were. meta.json lists each file's etag; a file whose content didn't change keeps its
previous `updated_at`, so the frontend only refetches what changed.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import shutil
import subprocess
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from . import strategies as strat
from .config import PIPELINE_DIR
from .dedupe import dedupe_articles
from .model import MODELS
from .sentiment import label_for
from .store import Store

SCHEMA_VERSION = "1.1.0"  # 1.1: added news/index.json
SCHEMA_DIR = PIPELINE_DIR.parent / "schema"
API_PATH = Path("api") / "v1"
NEWS_LIMIT = 200
SNIPPET_CHARS = 240
COIN_NEWS_LIMIT = 20
STRATEGY_LABELS = {
    "EW": "Equal weight (always invested)",
    "OLS": "OLS + sentiment filter",
    "RIDGE": "Ridge + sentiment filter",
    "GBR": "Gradient boosting + sentiment filter",
}
ATTRIBUTION = [
    "Data provided by CoinGecko (https://www.coingecko.com)",
    "Daily candles from Kraken public market data",
    "News via GNews (https://gnews.io); articles belong to their publishers",
]
DISCLAIMER = ("Backtested research output for display only. Past results do not predict "
              "future returns. Not investment advice.")
# file name -> schema file
SCHEMAS = {
    "meta.json": "meta.schema.json",
    "market.json": "market.schema.json",
    "coins/index.json": "coins_index.schema.json",
    "news/latest.json": "news_latest.schema.json",
    "news/index.json": "news_index.schema.json",
    "strategies.json": "strategies.schema.json",
    "summary.json": "summary.schema.json",
}
COIN_SCHEMA = "coin.schema.json"


class ExportError(RuntimeError):
    pass


# --------------------------------------------------------------------------- helpers
def _finite(x) -> bool:
    return x is not None and not (isinstance(x, float) and math.isnan(x)) and \
        not (isinstance(x, (float, np.floating)) and not np.isfinite(x))


def price(x):
    """8 significant figures; None for missing."""
    if not _finite(x):
        return None
    x = float(x)
    return 0.0 if x == 0 else float(f"{x:.8g}")


def ratio(x, dp: int = 4):
    return round(float(x), dp) if _finite(x) else None


def iso(ts) -> str:
    ts = pd.Timestamp(ts)
    ts = ts.tz_localize("UTC") if ts.tzinfo is None else ts.tz_convert("UTC")
    return ts.strftime("%Y-%m-%dT%H:%M:%SZ")


def day(ts) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


def col(values, fn=ratio) -> list:
    return [fn(v) for v in values]


def dumps(doc: dict) -> str:
    return json.dumps(doc, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def etag(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:16]


# --------------------------------------------------------------------------- inputs
@dataclass
class Inputs:
    """Everything export needs, read once from the store."""
    now: pd.Timestamp
    universe: pd.DataFrame
    ohlcv: pd.DataFrame
    snapshots: pd.DataFrame
    features: pd.DataFrame
    predictions: pd.DataFrame
    strategy_returns: pd.DataFrame
    news: pd.DataFrame
    sentiment: pd.DataFrame
    tags: pd.DataFrame
    daily_sentiment: pd.DataFrame
    state: dict = field(default_factory=dict)

    @classmethod
    def load(cls, store: Store, now: datetime | None = None) -> Inputs:
        now = pd.Timestamp(now or datetime.now(timezone.utc))
        now = now.tz_localize("UTC") if now.tzinfo is None else now.tz_convert("UTC")
        names = ["universe", "ohlcv", "snapshots", "features", "predictions", "strategy_returns",
                 "news", "sentiment", "tags", "daily_sentiment"]
        return cls(now=now, state=store.read_state(), **{n: store.read(n) for n in names})

    def latest_snapshot(self) -> pd.DataFrame:
        if self.snapshots.empty:
            return pd.DataFrame(columns=["symbol", "price", "change_pct_24h", "image_url"])
        s = self.snapshots
        return s[s["snapshot_at"] == s["snapshot_at"].max()].set_index("symbol")

    def scored_news(self, unique: bool = False) -> pd.DataFrame:
        """news + sentiment, newest first, with the symbols each article is tagged with.
        `unique` drops syndicated copies of a story, for sentiment averages and counts."""
        if self.news.empty:
            return pd.DataFrame()
        news = dedupe_articles(self.news) if unique else self.news
        n = news.merge(self.sentiment, on="article_id", how="inner")
        if not self.tags.empty:
            sy = self.tags.groupby("article_id").agg(symbols=("symbol", list),
                                                      is_macro=("is_macro", "any"))
            n = n.merge(sy, left_on="article_id", right_index=True, how="inner")
        else:
            n["symbols"], n["is_macro"] = [["MARKET"]] * len(n), False
        return n.sort_values("published_at", ascending=False).reset_index(drop=True)


# --------------------------------------------------------------------------- documents
def _coin_rows(inp: Inputs) -> pd.DataFrame:
    """Latest close, 1d/7d return, volatility, sentiment and signals per coin."""
    snap = inp.latest_snapshot()
    o = inp.ohlcv.sort_values("date")
    last = o.groupby("symbol").tail(1).set_index("symbol")
    feats = inp.features.sort_values("date").groupby("symbol").tail(1).set_index("symbol") \
        if not inp.features.empty else pd.DataFrame()
    rows = []
    week_ago = (inp.now.tz_localize(None).normalize() - pd.Timedelta(days=7))
    news = inp.scored_news(unique=True)
    recent = news[news["published_at"] >= inp.now - pd.Timedelta(days=7)] if not news.empty else news
    preds = inp.predictions
    sig_date = preds["date"].max() if not preds.empty else None
    for u in inp.universe.sort_values("rank").itertuples():
        if u.symbol not in last.index:
            continue
        hist = o[o["symbol"] == u.symbol]
        close = snap["price"].get(u.symbol) if u.symbol in snap.index else None
        close = close if _finite(close) and close > 0 else last.loc[u.symbol, "close"]
        if u.symbol in snap.index and _finite(snap.loc[u.symbol, "change_pct_24h"]):
            r1 = snap.loc[u.symbol, "change_pct_24h"] / 100
        else:
            r1 = feats["return"].get(u.symbol) if not feats.empty else None
        base7 = hist[hist["date"] <= week_ago]["close"]
        r7 = close / base7.iloc[-1] - 1 if len(base7) else None
        coin_news = recent[recent["symbols"].apply(lambda s, sym=u.symbol: sym in s)] \
            if not recent.empty else recent
        sent = coin_news["comp_avg"].mean() if len(coin_news) else None
        sig = {m: None for m in MODELS}
        if sig_date is not None:
            p = preds[(preds["symbol"] == u.symbol) & (preds["date"] == sig_date)]
            if len(p):
                sig = {m: int(p.iloc[0][f"signal_{m}"]) for m in MODELS}
        live = u.symbol in snap.index
        spark = list(hist["close"].tail(7)) + ([close] if live else [])
        rows.append({
            "symbol": u.symbol, "name": u.name,
            "rank": int(u.rank) if _finite(u.rank) else None,
            "image_url": snap["image_url"].get(u.symbol) if u.symbol in snap.index else None,
            "close": close, "return_1d": r1, "return_7d": r7,
            "volatility_14": feats["volatility_14"].get(u.symbol) if not feats.empty else None,
            "sentiment": sent, "articles_7d": len(coin_news), "signals": sig,
            "sparkline_7d": spark,
            "price_source": "kraken" if isinstance(u.kraken_pair, str) else "coingecko",
        })
    return pd.DataFrame(rows)


def coins_index(inp: Inputs, coins: pd.DataFrame) -> dict:
    out = []
    for c in coins.to_dict("records"):
        out.append({
            "symbol": c["symbol"], "name": c["name"], "rank": c["rank"],
            "image_url": c["image_url"] if isinstance(c["image_url"], str) else None,
            "close": price(c["close"]), "return_1d": ratio(c["return_1d"]),
            "return_7d": ratio(c["return_7d"]), "volatility_14": ratio(c["volatility_14"]),
            "sentiment": ratio(c["sentiment"]), "sentiment_label": label_for(_num(c["sentiment"])),
            "articles_7d": c["articles_7d"], "signals": c["signals"],
            "sparkline_7d": col(c["sparkline_7d"], price), "price_source": c["price_source"],
        })
    return {"schema_version": SCHEMA_VERSION, "as_of": iso(inp.now), "coins": out}


def _num(x) -> float:
    return float(x) if _finite(x) else float("nan")


def market(inp: Inputs, coins: pd.DataFrame) -> dict:
    news = inp.scored_news(unique=True)
    def window_mean(start, end):
        if news.empty:
            return None, 0
        w = news[(news["published_at"] > start) & (news["published_at"] <= end)]
        return (w["comp_avg"].mean() if len(w) else None), len(w)
    latest, n24 = window_mean(inp.now - pd.Timedelta(hours=24), inp.now)
    prev, _ = window_mean(inp.now - pd.Timedelta(hours=48), inp.now - pd.Timedelta(hours=24))

    ds = inp.daily_sentiment
    series = {"date": [], "market": [], "all_coins": [], "articles": []}
    if not news.empty:
        n = news.assign(date=news["published_at"].dt.tz_convert(None).dt.normalize())
        per_day = n.groupby("date").agg(all=("comp_avg", "mean"), articles=("article_id", "size"))
        mkt = ds[ds["symbol"] == "MARKET"].set_index("date")["sentiment"] if not ds.empty else {}
        for d, row in per_day.sort_index().iterrows():
            series["date"].append(day(d))
            series["market"].append(ratio(mkt.get(d)) if len(mkt) else None)
            series["all_coins"].append(ratio(row["all"]))
            series["articles"].append(int(row["articles"]))
    if latest is None and series["all_coins"]:
        latest = next((v for v in reversed(series["all_coins"]) if v is not None), None)

    up = int((coins["return_1d"] > 0).sum()) if len(coins) else 0
    down = int((coins["return_1d"] < 0).sum()) if len(coins) else 0
    movers = coins.dropna(subset=["return_1d"]).sort_values("return_1d", ascending=False)
    def mover(c):
        return {"symbol": c["symbol"], "name": c["name"], "close": price(c["close"]),
                "return_1d": ratio(c["return_1d"]), "sentiment": ratio(c["sentiment"])}
    return {
        "schema_version": SCHEMA_VERSION, "as_of": iso(inp.now),
        "sentiment": {
            "latest": ratio(latest), "label": label_for(_num(latest)),
            "change_24h": ratio(latest - prev) if _finite(latest) and _finite(prev) else None,
            "articles_24h": int(n24), "series": series,
        },
        "breadth": {"up_24h": up, "down_24h": down, "total": len(coins)},
        "top_gainers": [mover(c) for c in movers.head(5).to_dict("records")],
        "top_losers": [mover(c) for c in movers.tail(5).iloc[::-1].to_dict("records")],
    }


def coin_detail(inp: Inputs, c: dict) -> dict:
    sym = c["symbol"]
    o = inp.ohlcv[inp.ohlcv["symbol"] == sym].sort_values("date")
    ohlcv = {"date": col(o["date"], day), "open": col(o["open"], price),
             "high": col(o["high"], price), "low": col(o["low"], price),
             "close": col(o["close"], price), "volume_usd": col(o["usd_volume"], price),
             "partial_last": False}
    today = day(inp.now)
    if ohlcv["date"] and ohlcv["date"][-1] < today and not inp.snapshots.empty \
            and sym in inp.latest_snapshot().index:
        # today's candle isn't closed yet: show the latest price as a partial point
        for k, v in (("date", today), ("open", None), ("high", None), ("low", None),
                     ("close", price(c["close"])), ("volume_usd", None)):
            ohlcv[k].append(v)
        ohlcv["partial_last"] = True

    f = inp.features[inp.features["symbol"] == sym].sort_values("date") \
        if not inp.features.empty else pd.DataFrame(columns=["date"])
    features = {"date": col(f["date"], day)}
    for k in ("return", "volatility_14", "momentum_14", "var_5", "drawdown", "sentiment"):
        features[k] = col(f[k]) if k in f else []

    p = inp.predictions[inp.predictions["symbol"] == sym].sort_values("date") \
        if not inp.predictions.empty else pd.DataFrame(columns=["date", "target_next_return"])
    preds = {"date": col(p["date"], day), "target": "next_day_return",
             "actual": col(p["target_next_return"], lambda v: ratio(v, 6))}
    for m in MODELS:
        preds[m] = col(p[m], lambda v: ratio(v, 6)) if m in p else []

    news = inp.scored_news()
    ids = [] if news.empty else \
        news[news["symbols"].apply(lambda s: sym in s)]["article_id"].head(COIN_NEWS_LIMIT).tolist()
    return {
        "schema_version": SCHEMA_VERSION, "symbol": sym, "name": c["name"], "as_of": iso(inp.now),
        "ohlcv": ohlcv, "features": features, "predictions": preds,
        "signals_latest": c["signals"],
        "signal_date": day(p["date"].max()) if len(p) else None,
        "news_ids": ids,
    }


def news_latest(inp: Inputs) -> dict:
    news = inp.scored_news().head(NEWS_LIMIT)
    out = []
    for a in news.to_dict("records"):
        out.append({
            "id": a["article_id"], "title": a["title"],
            "snippet": _trim(a.get("description"), SNIPPET_CHARS), "url": a["url"],
            "source": a.get("source_name") if isinstance(a.get("source_name"), str) else None,
            "provider": "gnews",
            "image_url": a.get("image_url") if isinstance(a.get("image_url"), str) else None,
            "published_at": iso(a["published_at"]),
            "symbols": sorted(a["symbols"], key=lambda s: (s == "MARKET", s)),
            "is_macro": bool(a["is_macro"]),
            "sentiment": {"compound": ratio(a["comp_avg"]), "pos": _avg_scores(a, "pos"),
                          "neg": _avg_scores(a, "neg"), "neu": _avg_scores(a, "neu"), "label": label_for(_num(a["comp_avg"]))},
        })
    return {"schema_version": SCHEMA_VERSION, "as_of": iso(inp.now), "articles": out}


def _avg_scores(a: dict, k: str) -> float | None:
    """Mean of the VADER and Hugging Face scores for one of pos / neg / neu."""
    vals = [v for v in (a.get(f"{k}_vr"), a.get(f"{k}_hf")) if _finite(v)]
    return ratio(sum(vals) / len(vals)) if vals else None


def _trim(text: object, limit: int) -> str:
    s = text if isinstance(text, str) else ""
    return s if len(s) <= limit else s[: limit - 1].rsplit(" ", 1)[0] + "…"


def news_index(inp: Inputs) -> dict:
    """Every stored article (the store keeps 180 days), compact, for search and article pages."""
    news = inp.scored_news()
    out = []
    for a in ([] if news.empty else news.to_dict("records")):
        out.append({
            "id": a["article_id"], "title": a["title"],
            "snippet": _trim(a.get("description"), SNIPPET_CHARS), "url": a["url"],
            "source": a.get("source_name") if isinstance(a.get("source_name"), str) else None,
            "image_url": a.get("image_url") if isinstance(a.get("image_url"), str) else None,
            "published_at": iso(a["published_at"]),
            "symbols": sorted(a["symbols"], key=lambda s: (s == "MARKET", s)),
            "is_macro": bool(a["is_macro"]),
            "sentiment": {"compound": ratio(a["comp_avg"]), "pos": _avg_scores(a, "pos"),
                          "neg": _avg_scores(a, "neg"), "neu": _avg_scores(a, "neu"),
                          "vader": ratio(a.get("comp_vr")), "hf": ratio(a.get("comp_hf")),
                          "label": label_for(_num(a["comp_avg"]))},
        })
    return {"schema_version": SCHEMA_VERSION, "as_of": iso(inp.now), "articles": out}


def strategies_doc(inp: Inputs) -> dict | None:
    model_state = inp.state.get("model")
    r = inp.strategy_returns
    if not model_state or r.empty:
        return None
    r = r.set_index(pd.to_datetime(r["date"])).drop(columns="date").sort_index()
    ids = ["EW", *MODELS]
    curves = strat.equity_curves(r)
    rolling = strat.rolling_stats(r)
    corr = r[ids].corr()
    preds = inp.predictions
    sig_date = preds["date"].max()
    latest = preds[preds["date"] == sig_date]
    current = [{"strategy": m, "symbol": s} for m in MODELS
               for s in sorted(latest[latest[f"signal_{m}"] == 1]["symbol"])]
    fit = model_state.get("fit", {})
    return {
        "schema_version": SCHEMA_VERSION, "as_of": iso(model_state["updated_at"]),
        "target": "next_day_return",
        "train_window": model_state["train_window"], "test_window": model_state["test_window"],
        "signal_date": day(sig_date), "cost_bps": model_state.get("cost_bps", strat.COST_BPS),
        "features": model_state.get("features", []),
        "strategies": [{
            "id": s, "label": STRATEGY_LABELS[s],
            "metrics": {k: (ratio(v) if k != "days" else int(v))
                        for k, v in model_state["metrics"][s].items()},
            "model_fit": {k: ratio(v, 6) for k, v in fit[s].items()} if s in fit else None,
        } for s in ids],
        "equity_curves": {"date": col(curves.index, day), **{s: col(curves[s]) for s in ids}},
        "rolling": {"date": col(r.index, day),
                    "sharpe_30d": {s: col(rolling["sharpe"][s]) for s in ids},
                    "vol_30d": {s: col(rolling["vol"][s]) for s in ids}},
        "correlation": {"labels": ids,
                        "matrix": [[ratio(corr.loc[a, b]) for b in ids] for a in ids]},
        "current_signals": current,
        "disclaimer": DISCLAIMER,
    }


def template_summary(inp: Inputs, mkt: dict, coins: pd.DataFrame) -> dict:
    """Plain-language summary built only from computed numbers (the fallback for the daily
    Gemini summary in summary.py)."""
    s = mkt["sentiment"]
    b = mkt["breadth"]
    gain = mkt["top_gainers"][0] if mkt["top_gainers"] else None
    lose = mkt["top_losers"][0] if mkt["top_losers"] else None
    pct = lambda x: f"{x * 100:+.1f}%"
    if s["latest"] is not None:
        mood = (f"News sentiment is {s['label']} ({s['latest']:+.2f}) across "
                f"{s['articles_24h']} articles in the last 24 hours")
    else:
        mood = "There were no scored articles in the last 24 hours"
    if s["change_24h"] is not None:
        mood += f", {'up' if s['change_24h'] >= 0 else 'down'} {abs(s['change_24h']):.2f} on the day before"
    paragraphs = [mood + "."]
    if b["total"]:
        line = f"{b['up_24h']} of {b['total']} tracked coins rose over 24 hours"
        if gain and lose:
            line += (f"; {gain['symbol']} led ({pct(gain['return_1d'])}) and "
                     f"{lose['symbol']} lagged ({pct(lose['return_1d'])})")
        paragraphs.append(line + ".")
    points = []
    if gain:
        points.append({"text": f"{gain['symbol']} {pct(gain['return_1d'])} over 24h",
                       "refs": [f"coins/{gain['symbol']}.json"]})
    if lose:
        points.append({"text": f"{lose['symbol']} {pct(lose['return_1d'])} over 24h",
                       "refs": [f"coins/{lose['symbol']}.json"]})
    headline = f"Sentiment {s['label']}; {b['up_24h']}/{b['total']} coins up" if b["total"] \
        else f"Sentiment {s['label']}"
    news = inp.scored_news().head(3)
    return {
        "schema_version": SCHEMA_VERSION, "as_of": iso(inp.now), "method": "template",
        "model": None, "headline": headline, "paragraphs": paragraphs, "key_points": points,
        "sources": [{"id": a["article_id"], "title": a["title"], "url": a["url"]}
                    for a in news.to_dict("records")],
    }


# --------------------------------------------------------------------------- writing
def build_documents(inp: Inputs) -> dict[str, dict]:
    coins = _coin_rows(inp)
    if coins.empty:
        raise ExportError("no coins with price data to export")
    mkt = market(inp, coins)
    docs = {
        "market.json": mkt,
        "coins/index.json": coins_index(inp, coins),
        "news/latest.json": news_latest(inp),
        "news/index.json": news_index(inp),
        "summary.json": template_summary(inp, mkt, coins),
    }
    s = strategies_doc(inp)
    if s is not None:
        docs["strategies.json"] = s
    for c in coins.to_dict("records"):
        docs[f"coins/{c['symbol']}.json"] = coin_detail(inp, c)
    return docs


def _schema_for(name: str) -> str:
    return SCHEMAS.get(name) or (COIN_SCHEMA if name.startswith("coins/") else "")


def validate(docs: dict[str, dict], schema_dir: Path = SCHEMA_DIR) -> None:
    from jsonschema import Draft202012Validator, FormatChecker

    validators = {}
    errors = []
    for name, doc in docs.items():
        sname = _schema_for(name)
        if sname not in validators:
            schema = json.loads((schema_dir / sname).read_text())
            validators[sname] = Draft202012Validator(schema, format_checker=FormatChecker())
        for err in validators[sname].iter_errors(doc):
            path = "/".join(str(p) for p in err.absolute_path)
            errors.append(f"{name}: {path or '(root)'}: {err.message[:200]}")
    if errors:
        raise ExportError("schema validation failed:\n  " + "\n  ".join(errors[:20]))


def _pipeline_commit() -> str | None:
    sha = os.getenv("GITHUB_SHA")
    if sha:
        return sha[:7]
    try:
        out = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=PIPELINE_DIR,
                             capture_output=True, text=True, timeout=5, check=True)
        return out.stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


# Minute past the hour of the scheduled hourly run (.github/workflows/pipeline.yml).
HOURLY_MINUTE = 23


def build_meta(inp: Inputs, texts: dict[str, str], previous: dict | None, job: str,
               warnings: list[str]) -> dict:
    prev_files = (previous or {}).get("files", {})
    files = {}
    for name in sorted(texts):
        tag = etag(texts[name])
        old = prev_files.get(name, {})
        files[name] = {"etag": tag,
                       "updated_at": old["updated_at"] if old.get("etag") == tag else iso(inp.now)}
    nxt = inp.now.floor("h") + timedelta(minutes=HOURLY_MINUTE)
    if nxt <= inp.now:
        nxt += timedelta(hours=1)
    news_from = inp.news["published_at"].min() if not inp.news.empty else None
    return {
        "schema_version": SCHEMA_VERSION, "generated_at": iso(inp.now), "job": job,
        "next_run_estimate": iso(nxt), "pipeline_commit": _pipeline_commit(),
        "data_window": {"ohlcv_from": day(inp.ohlcv["date"].min()),
                        "ohlcv_to": day(inp.ohlcv["date"].max()),
                        "news_from": day(news_from) if news_from is not None else None},
        "files": files,
        "status": {"ok": True, "warnings": warnings[:50]},
        "attribution": ATTRIBUTION,
    }


def export(store: Store, out_dir: Path, job: str = "manual", warnings: list[str] | None = None,
           now: datetime | None = None, schema_dir: Path = SCHEMA_DIR,
           summarise: Callable[[dict, dict, list[dict]], dict] | None = None) -> dict:
    """Build, validate and atomically publish api/v1 under out_dir. Returns meta.

    `summarise(template, market, latest_articles)` may replace the template summary (the
    daily Gemini summary in summary.py); it must return a valid summary.json document."""
    inp = Inputs.load(store, now)
    docs = build_documents(inp)
    if summarise is not None:
        docs["summary.json"] = summarise(docs["summary.json"], docs["market.json"],
                                         docs["news/latest.json"]["articles"])
    validate(docs, schema_dir)
    texts = {name: dumps(doc) for name, doc in docs.items()}

    final = Path(out_dir) / API_PATH
    prev_meta_path = final / "meta.json"
    previous = json.loads(prev_meta_path.read_text()) if prev_meta_path.exists() else None
    meta = build_meta(inp, texts, previous, job, warnings or [])
    validate({"meta.json": meta}, schema_dir)
    texts["meta.json"] = dumps(meta)

    staging = final.parent / f".v1-staging-{os.getpid()}"
    if staging.exists():
        shutil.rmtree(staging)
    for name, text in texts.items():
        path = staging / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    old = final.parent / f".v1-old-{os.getpid()}"
    if final.exists():
        os.replace(final, old)
    os.replace(staging, final)
    if old.exists():
        shutil.rmtree(old)
    return meta
