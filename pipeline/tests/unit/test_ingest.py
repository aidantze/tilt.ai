from datetime import datetime, timezone

import pandas as pd
import pytest

from tilt_pipeline import ingest
from tilt_pipeline.sources import CallStats, SourceError
from tilt_pipeline.sources.gnews import ARTICLE_COLUMNS
from tilt_pipeline.store import Store

NOW = datetime(2026, 12, 11, 0, 20, tzinfo=timezone.utc)

UNIVERSE = pd.DataFrame({
    "symbol": ["BTC", "HYPE", "SOL"], "coingecko_id": ["bitcoin", "hyperliquid", "solana"],
    "name": ["Bitcoin", "Hyperliquid", "Solana"], "rank": [1, 2, 3],
    "kraken_pair": ["XXBTZUSD", None, "SOLUSD"],
})


class FakeHttp:
    def __init__(self):
        self.stats = CallStats()


class FakeKraken:
    def __init__(self, fail=None):
        self.http, self.fail, self.pairs_called = FakeHttp(), fail or {}, []

    def daily_ohlc(self, pair, since=None, today=None):
        self.pairs_called.append(pair)
        if pair in self.fail:
            raise self.fail[pair]
        dates = pd.date_range("2026-12-08", "2026-12-10")
        return pd.DataFrame({"date": dates, "open": 1.0, "high": 2.0, "low": 0.5, "close": 1.5,
                             "vwap": 1.2, "volume": 10.0, "trades": 3})


class FakeCoinGecko:
    def __init__(self):
        self.http, self.history_called = FakeHttp(), []

    def daily_history(self, coin_id, days=365):
        self.history_called.append(coin_id)
        return pd.DataFrame({"date": pd.date_range("2026-12-08", "2026-12-10"), "close": 40.0,
                             "usd_volume": 400.0, "market_cap": 1e9})


class FakeGNews:
    def __init__(self):
        self.http, self.queries = FakeHttp(), []

    def search(self, query, since=None, until=None, now=None, **kw):
        self.queries.append((query, since, until))
        n = len(self.queries)
        return pd.DataFrame([{c: None for c in ARTICLE_COLUMNS} | {
            "article_id": f"a{n}", "title": f"t{n}", "url": f"https://x.test/{n}",
            "published_at": pd.Timestamp("2026-12-10T08:00:00Z") + pd.Timedelta(minutes=n),
            "query": query}])


def clients(**kw):
    return ingest.Clients(coingecko=kw.get("cg", FakeCoinGecko()), kraken=kw.get("kr", FakeKraken()),
                          gnews=kw.get("gn", FakeGNews()))


def test_backfill_prices_routes_kraken_and_coingecko(tmp_path):
    store, c = Store(tmp_path), clients()
    result = ingest.backfill_prices(store, c, UNIVERSE, days=365, today=NOW)
    ohlcv = store.read("ohlcv")
    assert c.kraken.pairs_called == ["XXBTZUSD", "SOLUSD"]
    assert c.coingecko.history_called == ["hyperliquid"]
    assert dict(ohlcv.groupby("symbol")["source"].first()) == {
        "BTC": "kraken", "HYPE": "coingecko_close", "SOL": "kraken"}
    assert result.rows_total == 9 and not result.warnings


def test_one_failing_coin_is_skipped_with_a_warning(tmp_path):
    kr = FakeKraken(fail={"SOLUSD": SourceError("kraken", "Unknown asset pair")})
    result = ingest.backfill_prices(Store(tmp_path), clients(kr=kr), UNIVERSE, today=NOW)
    assert result.rows_total == 6
    assert result.warnings and "SOL" in result.warnings[0]


def test_auth_errors_stop_the_step(tmp_path):
    kr = FakeKraken(fail={"XXBTZUSD": SourceError("kraken", "bad key", status=401)})
    with pytest.raises(SourceError):
        ingest.backfill_prices(Store(tmp_path), clients(kr=kr), UNIVERSE, today=NOW)


def test_fetch_news_moves_cursor_and_rotates_coins(tmp_path):
    store, gn = Store(tmp_path), FakeGNews()
    c = clients(gn=gn)
    ingest.fetch_news(store, c, UNIVERSE, now=NOW)
    state = store.read_state()
    assert [q for q, *_ in gn.queries] == [ingest.MARKET_QUERY, '"Bitcoin"', '"Hyperliquid"']
    assert state["news_rotation"] == 2
    assert pd.Timestamp(state["news_cursor"]) == pd.Timestamp("2026-12-10T08:03:00Z")

    ingest.fetch_news(store, c, UNIVERSE, now=NOW)
    market_since = gn.queries[3][1]
    assert pd.Timestamp(market_since) == pd.Timestamp("2026-12-10T08:03:01Z")  # cursor + 1s
    assert gn.queries[4][0] == '"Solana"'  # rotation continued and wrapped
    assert len(store.read("news")) == 6


def test_news_is_skipped_without_a_key(tmp_path):
    c = ingest.Clients(coingecko=FakeCoinGecko(), kraken=FakeKraken(), gnews=None)
    result = ingest.fetch_news(Store(tmp_path), c, UNIVERSE, now=NOW)
    assert result.warnings == ["GNEWS_API_KEY not set, skipping news"]


def test_backfill_news_request_budget(tmp_path):
    gn = FakeGNews()
    ingest.backfill_news(Store(tmp_path), clients(gn=gn), UNIVERSE, days=30, now=NOW)
    # 30 daily market windows + top coins (only 3 in this universe)
    assert len(gn.queries) == 33
    newest_window_end = gn.queries[0][2]
    assert newest_window_end == NOW.replace(hour=12, day=10)  # 12h free-plan delay


def test_blocked_publishers_are_never_stored_but_cursor_moves(tmp_path):
    store = Store(tmp_path)
    # an old blocked article already in the store gets purged too
    old = FakeGNews().search("x").assign(article_id="old", url="https://cointelegraph.com/news/old",
                                         source_url="https://cointelegraph.com")
    store.upsert("news", old)

    class MixedGNews(FakeGNews):
        def search(self, query, **kw):
            df = super().search(query, **kw)
            if len(self.queries) == 1:  # the market query returns a Cointelegraph story
                df = df.assign(url="https://www.cointelegraph.com/news/story",
                               source_url="https://cointelegraph.com",
                               published_at=pd.Timestamp("2026-12-10T09:00:00Z"))
            return df

    ingest.fetch_news(store, clients(gn=MixedGNews()), UNIVERSE, now=NOW)
    news = store.read("news")
    assert not news["url"].str.contains("cointelegraph").any()
    assert len(news) == 2
    assert pd.Timestamp(store.read_state()["news_cursor"]) == pd.Timestamp("2026-12-10T09:00:00Z")


def test_is_blocked_source_matches_subdomains_only_on_real_domain():
    assert ingest.is_blocked_source("https://cointelegraph.com/a")
    assert ingest.is_blocked_source("https://es.cointelegraph.com/a")
    assert ingest.is_blocked_source("https://aggregator.test/a", "https://www.cointelegraph.com")
    assert not ingest.is_blocked_source("https://notcointelegraph.com/a")
    assert not ingest.is_blocked_source(None, None)


def test_new_coins_get_history_without_overwriting_existing_candles(tmp_path):
    store = Store(tmp_path)
    old = UNIVERSE[UNIVERSE["symbol"] != "HYPE"]
    ingest.backfill_prices(store, clients(), old, today=NOW)
    long_btc = pd.DataFrame({"symbol": "BTC", "date": pd.date_range("2026-10-01", periods=60),
                             "open": 9.0, "high": 9.0, "low": 9.0, "close": 9.0,
                             "usd_volume": 1.0, "crypto_volume": 1.0, "source": "kraken"})
    store.upsert("ohlcv", long_btc)
    # HYPE just joined: one full candle built from intraday data, no history
    store.upsert("ohlcv", pd.DataFrame({"symbol": ["HYPE"], "date": [pd.Timestamp("2026-12-10")],
                                        "open": [1.0], "high": [2.0], "low": [0.5], "close": [1.7],
                                        "usd_volume": [5.0], "crypto_volume": [None],
                                        "source": ["coingecko_ohlc"]}))
    c = clients()
    r = ingest.backfill_new_coins(store, c, UNIVERSE, today=NOW)
    assert c.coingecko.history_called == ["hyperliquid"]
    assert c.kraken.pairs_called == ["SOLUSD"]  # SOL has 3 days only; BTC has 60+, skipped
    assert r.name == "backfill_new_coins" and r.rows_added == 2  # HYPE 12-08, 12-09
    hype = store.read("ohlcv").query("symbol == 'HYPE'").set_index("date")
    assert hype.loc["2026-12-10", "source"] == "coingecko_ohlc"  # kept, not overwritten
    assert len(hype) == 3


def test_no_backfill_when_every_coin_has_history(tmp_path):
    store = Store(tmp_path)
    store.upsert("ohlcv", pd.DataFrame({"symbol": "BTC", "date": pd.date_range("2026-10-01", periods=40),
                                        "close": 1.0}))
    c = clients()
    r = ingest.backfill_new_coins(store, c, UNIVERSE[UNIVERSE["symbol"] == "BTC"], today=NOW)
    assert c.kraken.pairs_called == [] and r.rows_added == 0
