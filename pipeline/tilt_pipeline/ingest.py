"""Pull data from the providers into the store. Every step is incremental and idempotent."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

import pandas as pd

from . import candles
from .sources import CoinGeckoClient, GNewsClient, KrakenClient, SourceError
from .store import Store
from .universe import build_universe, drop_mismatched_kraken_pairs

log = logging.getLogger(__name__)

# Space means AND in GNews, so this is "any of these words"
MARKET_QUERY = "crypto OR cryptocurrency OR bitcoin OR ethereum OR blockchain"
COIN_QUERIES_PER_RUN = 2
ROTATION_TOP_COINS = 10
BACKFILL_TOP_COIN_QUERIES = 5
AUTH_STATUSES = {400, 401, 403}  # bad/missing key or quota used up: stop, don't retry per coin
# Publishers whose terms forbid automated use or AI processing of their content
BLOCKED_NEWS_DOMAINS = {"cointelegraph.com"}


@dataclass
class Clients:
    coingecko: CoinGeckoClient
    kraken: KrakenClient
    gnews: GNewsClient | None = None

    def call_stats(self) -> dict[str, dict[str, int]]:
        stats = {"coingecko": self.coingecko.http.stats.as_dict(),
                 "kraken": self.kraken.http.stats.as_dict()}
        if self.gnews is not None:
            stats["gnews"] = self.gnews.http.stats.as_dict()
        return stats


@dataclass
class StepResult:
    name: str
    rows_added: int = 0
    rows_total: int = 0
    warnings: list[str] = field(default_factory=list)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def kraken_pair(row) -> str | None:
    """The coin's Kraken pair, or None (missing values can come back as NaN, which is truthy)."""
    pair = getattr(row, "kraken_pair", None)
    return pair if isinstance(pair, str) and pair else None


def _per_coin_error(exc: SourceError, symbol: str, result: StepResult) -> None:
    if exc.status in AUTH_STATUSES:
        raise exc
    msg = f"{symbol}: {exc}"
    log.warning(msg)
    result.warnings.append(msg)


# --- universe ---------------------------------------------------------------

def refresh_universe(store: Store, clients: Clients, top_n: int) -> pd.DataFrame:
    markets = clients.coingecko.markets(per_page=max(100, top_n * 2))
    pairs = clients.kraken.asset_pairs()
    old = store.read("universe")
    previous = set(old["symbol"]) if not old.empty else set()
    universe = build_universe(markets, pairs, top_n=top_n, previous=previous)
    if previous:
        joined, left = set(universe["symbol"]) - previous, previous - set(universe["symbol"])
        if joined or left:
            log.info("universe: joined %s; left %s", sorted(joined) or "none", sorted(left) or "none")
    mapped = [p for p in universe["kraken_pair"] if isinstance(p, str)]
    universe, dropped = drop_mismatched_kraken_pairs(
        universe, markets, clients.kraken.last_prices(mapped))
    for msg in dropped:
        log.warning("universe: unmapped %s", msg)
    universe["updated_at"] = pd.Timestamp(utcnow())
    store.write("universe", universe)
    on_kraken = sum(kraken_pair(r) is not None for r in universe.itertuples())
    log.info("universe: %d coins (%d on Kraken)", len(universe), on_kraken)
    return universe


def load_universe(store: Store) -> pd.DataFrame:
    universe = store.read("universe")
    if universe.empty:
        raise RuntimeError("No coin universe in the store yet. Run `backfill` first.")
    return universe


# --- prices -----------------------------------------------------------------

def backfill_prices(store: Store, clients: Clients, universe: pd.DataFrame, days: int = 365,
                    today: datetime | None = None, overwrite: bool = True,
                    name: str = "backfill_prices") -> StepResult:
    """Daily history per coin: Kraken candles where listed, CoinGecko close/volume otherwise.

    overwrite=False keeps rows already in the store (e.g. a full candle built from intraday
    data is not replaced by a close-only history row for the same day).
    """
    today = today or utcnow()
    start = pd.Timestamp(today.date()) - pd.Timedelta(days=days)
    result = StepResult(name)
    frames = []
    for row in universe.itertuples():
        try:
            pair = kraken_pair(row)
            if pair:
                raw = clients.kraken.daily_ohlc(pair, today=today.date())
                df = candles.from_kraken(row.symbol, raw)
            else:
                raw = clients.coingecko.daily_history(row.coingecko_id, days=days)
                df = candles.from_coingecko_history(row.symbol, raw)
        except SourceError as exc:
            _per_coin_error(exc, row.symbol, result)
            continue
        frames.append(df[df["date"] >= start])
    if frames:
        new = pd.concat(frames, ignore_index=True)
        if not overwrite:
            existing = store.read("ohlcv")
            if not existing.empty:
                keys = pd.MultiIndex.from_frame(existing[["symbol", "date"]])
                new = new[~pd.MultiIndex.from_frame(new[["symbol", "date"]]).isin(keys)]
        up = store.upsert("ohlcv", new)
        result.rows_added, result.rows_total = up.added, up.total
    return result


MIN_HISTORY_DAYS = 30


def backfill_new_coins(store: Store, clients: Clients, universe: pd.DataFrame, days: int = 365,
                       today: datetime | None = None) -> StepResult:
    """Fetch full history for coins with under MIN_HISTORY_DAYS of prices, e.g. a coin that
    just entered the top N. One Kraken or CoinGecko call per such coin."""
    ohlcv = store.read("ohlcv")
    counts = ohlcv.groupby("symbol").size() if not ohlcv.empty else pd.Series(dtype=int)
    need = universe[universe["symbol"].map(counts).fillna(0) < MIN_HISTORY_DAYS]
    if need.empty:
        return StepResult("backfill_new_coins", rows_total=len(ohlcv))
    log.info("backfilling history for %s", ", ".join(need["symbol"]))
    return backfill_prices(store, clients, need, days=days, today=today, overwrite=False,
                           name="backfill_new_coins")


def snapshot_markets(store: Store, clients: Clients, universe: pd.DataFrame,
                     now: datetime | None = None) -> tuple[StepResult, pd.DataFrame]:
    """Hourly: current price, 24h high/low/volume and market cap for every tracked coin."""
    now = now or utcnow()
    markets = clients.coingecko.markets(per_page=max(100, len(universe) * 2))
    snap = markets[markets["coingecko_id"].isin(universe["coingecko_id"])].copy()
    # Use our symbol for each id (the universe dedupes symbols CoinGecko reuses)
    snap["symbol"] = snap["coingecko_id"].map(dict(zip(universe["coingecko_id"], universe["symbol"])))
    snap["snapshot_at"] = pd.Timestamp(now).floor("h")
    up = store.upsert("snapshots", snap)
    return StepResult("snapshot_markets", up.added, up.total), snap


def update_daily_candles(store: Store, clients: Clients, universe: pd.DataFrame,
                         snapshot: pd.DataFrame, today: datetime | None = None) -> StepResult:
    """Daily: add the latest completed UTC day for every coin.

    Kraken coins get Kraken's candle. Others get CoinGecko 4-hour candles aggregated
    to the day, with volume from the run's market snapshot (24h volume at ~00:20 UTC).
    """
    today = today or utcnow()
    since = today - timedelta(days=4)
    volumes = dict(zip(snapshot["symbol"], snapshot["volume_24h"])) if not snapshot.empty else {}
    result = StepResult("update_daily_candles")
    frames = []
    for row in universe.itertuples():
        try:
            pair = kraken_pair(row)
            if pair:
                raw = clients.kraken.daily_ohlc(pair, since=since, today=today.date())
                frames.append(candles.from_kraken(row.symbol, raw))
            else:
                intraday = clients.coingecko.intraday_ohlc(row.coingecko_id, days=7)
                daily = candles.aggregate_intraday_to_daily(intraday, pd.Timestamp(today))
                frames.append(candles.from_coingecko_intraday(
                    row.symbol, daily.tail(1), volumes.get(row.symbol)))
        except SourceError as exc:
            _per_coin_error(exc, row.symbol, result)
    if frames:
        up = store.upsert("ohlcv", pd.concat(frames, ignore_index=True))
        result.rows_added, result.rows_total = up.added, up.total
    return result


# --- news -------------------------------------------------------------------

def _domain(url) -> str:
    host = urlsplit(url).netloc.lower() if isinstance(url, str) else ""
    return host.removeprefix("www.")


def is_blocked_source(url, source_url=None) -> bool:
    """True if the article or its publisher is on a domain in BLOCKED_NEWS_DOMAINS."""
    for host in (_domain(url), _domain(source_url)):
        if any(host == d or host.endswith("." + d) for d in BLOCKED_NEWS_DOMAINS):
            return True
    return False


def drop_blocked_sources(news: pd.DataFrame) -> pd.DataFrame:
    if news.empty:
        return news
    blocked = [is_blocked_source(u, s) for u, s in zip(news["url"], news["source_url"])]
    return news[[not b for b in blocked]]


def purge_blocked_news(store: Store) -> int:
    """Remove stored articles from blocked publishers (e.g. after adding a domain)."""
    news = store.read("news")
    kept = drop_blocked_sources(news)
    if len(kept) != len(news):
        store.write("news", kept)
    return len(news) - len(kept)


NEWS_RETENTION_DAYS = 180
# Columns from older versions that aren't kept (the article body excerpt is never used,
# and the store is public on the data branch)
DROPPED_NEWS_COLUMNS = ["content"]


def prune_news(store: Store, now: datetime | None = None,
               keep_days: int = NEWS_RETENTION_DAYS) -> StepResult:
    """Keep full articles for `keep_days` (whole UTC days); older ones survive only as
    daily sentiment averages, which process.score_news preserves."""
    result = StepResult("prune_news")
    news = store.read("news")
    if news.empty:
        return result
    cutoff = pd.Timestamp(now or utcnow()).tz_convert("UTC").normalize() - pd.Timedelta(days=keep_days)
    kept = news[news["published_at"] >= cutoff].drop(columns=DROPPED_NEWS_COLUMNS, errors="ignore")
    if len(kept) != len(news) or len(kept.columns) != len(news.columns):
        store.write("news", kept)
        for table in ("sentiment", "tags"):
            t = store.read(table)
            if not t.empty:
                store.write(table, t[t["article_id"].isin(kept["article_id"])])
    result.rows_added, result.rows_total = -(len(news) - len(kept)), len(kept)
    return result


def _save_news(store: Store, frames: list[pd.DataFrame], result: StepResult) -> None:
    frames = [f for f in frames if not f.empty]
    if not frames:
        return
    fetched = pd.concat(frames, ignore_index=True).drop(columns=DROPPED_NEWS_COLUMNS, errors="ignore")
    news = drop_blocked_sources(fetched)
    up = store.upsert("news", news)
    removed = purge_blocked_news(store)
    result.rows_added, result.rows_total = up.added, up.total - removed
    state = store.read_state()
    # Advance the cursor past everything fetched, blocked articles included
    newest = fetched["published_at"].max()
    old = pd.Timestamp(state["news_cursor"]) if state.get("news_cursor") else None
    state["news_cursor"] = (max(newest, old) if old is not None else newest).isoformat()
    store.write_state(state)


def fetch_news(store: Store, clients: Clients, universe: pd.DataFrame,
               now: datetime | None = None) -> StepResult:
    """Hourly: the market query since the cursor, plus a couple of rotating coin queries."""
    result = StepResult("fetch_news")
    if clients.gnews is None:
        result.warnings.append("GNEWS_API_KEY not set, skipping news")
        return result
    now = now or utcnow()
    state = store.read_state()
    cursor = pd.Timestamp(state["news_cursor"]) if state.get("news_cursor") else None
    since = (cursor + pd.Timedelta(seconds=1)).to_pydatetime() if cursor is not None \
        else now - timedelta(days=1)

    frames = [clients.gnews.search(MARKET_QUERY, since=since, now=now)]

    top = universe.sort_values("rank").head(ROTATION_TOP_COINS)
    start = state.get("news_rotation", 0)
    for i in range(COIN_QUERIES_PER_RUN):
        coin = top.iloc[(start + i) % len(top)]
        try:
            frames.append(clients.gnews.search(f'"{coin["name"]}"', since=now - timedelta(days=2),
                                               now=now))
        except SourceError as exc:
            _per_coin_error(exc, coin["symbol"], result)
    state = store.read_state()
    state["news_rotation"] = (start + COIN_QUERIES_PER_RUN) % len(top)
    store.write_state(state)

    _save_news(store, frames, result)
    return result


def backfill_news(store: Store, clients: Clients, universe: pd.DataFrame, days: int = 30,
                  now: datetime | None = None) -> StepResult:
    """One market query per day for the last `days` days (free plan keeps 30), plus the
    top coins over the whole window. Costs about days + 5 GNews requests."""
    result = StepResult("backfill_news")
    if clients.gnews is None:
        result.warnings.append("GNEWS_API_KEY not set, skipping news")
        return result
    now = now or utcnow()
    end = now - timedelta(hours=12)  # free plan delay
    frames = []
    for d in range(days):
        day_end = end - timedelta(days=d)
        frames.append(clients.gnews.search(MARKET_QUERY, since=day_end - timedelta(days=1),
                                           until=day_end, now=now))
    for coin in universe.sort_values("rank").head(BACKFILL_TOP_COIN_QUERIES).itertuples():
        try:
            frames.append(clients.gnews.search(f'"{coin.name}"', since=end - timedelta(days=days),
                                               until=end, now=now))
        except SourceError as exc:
            _per_coin_error(exc, coin.symbol, result)
    _save_news(store, frames, result)
    return result
