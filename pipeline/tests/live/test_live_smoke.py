"""Live smoke test: real API calls for 2 coins. Manual only:

    pytest -m live

Uses keys from pipeline/.env. Costs ~4 CoinGecko calls, ~3 Kraken calls and 1 GNews request.
"""
import pytest

from tilt_pipeline.config import load_settings
from tilt_pipeline.sources import CoinGeckoClient, GNewsClient, KrakenClient

pytestmark = pytest.mark.live


@pytest.fixture(scope="module")
def settings():
    return load_settings()


def test_coingecko_shapes(settings):
    cg = CoinGeckoClient(settings.coingecko_api_key)
    markets = cg.markets(per_page=10)
    assert {"BTC", "ETH"} <= set(markets["symbol"])
    history = cg.daily_history("bitcoin", days=30)
    assert 28 <= len(history) <= 31 and history["close"].gt(0).all()
    intraday = cg.intraday_ohlc("ethereum", days=2)
    assert len(intraday) >= 46


def test_kraken_shapes():
    kr = KrakenClient()
    pairs = kr.asset_pairs()
    assert "XXBTZUSD" in set(pairs["pair"])
    candles = kr.daily_ohlc("XETHZUSD")
    assert len(candles) >= 365 and (candles["high"] >= candles["low"]).all()


def test_gnews_shape(settings):
    if not settings.gnews_api_key:
        pytest.skip("GNEWS_API_KEY not set")
    df = GNewsClient(settings.gnews_api_key).search("bitcoin", max_articles=3)
    assert len(df) >= 1 and df["url"].str.startswith("http").all()
