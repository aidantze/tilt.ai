import pandas as pd
import pytest
import responses

from tilt_pipeline.sources import SourceError
from tilt_pipeline.sources.coingecko import BASE_URL, MARKET_COLUMNS


@responses.activate
def test_markets_parses_and_sends_demo_key(cg_client, fixture):
    responses.get(f"{BASE_URL}/coins/markets", json=fixture("coingecko_markets.json"))
    df = cg_client.markets(per_page=60)
    assert list(df.columns) == MARKET_COLUMNS
    assert len(df) == 60
    assert df.iloc[0]["symbol"] == "BTC" and df.iloc[0]["coingecko_id"] == "bitcoin"
    assert str(df["last_updated"].dt.tz) == "UTC"
    assert responses.calls[0].request.headers["x-cg-demo-api-key"] == "demo-key"


@responses.activate
def test_daily_history_shifts_midnight_points_to_previous_day_and_drops_partial(cg_client, fixture):
    raw = fixture("coingecko_market_chart_btc.json")
    responses.get(f"{BASE_URL}/coins/bitcoin/market_chart", json=raw)
    df = cg_client.daily_history("bitcoin", days=10)

    midnight = [p for p in raw["prices"] if p[0] % 86_400_000 == 0]
    assert len(df) == len(midnight)  # the trailing "now" point is gone
    assert df["date"].is_unique and df["date"].is_monotonic_increasing
    # the point at 2026-12-11 00:00 is the close of 2026-12-10
    last_ts, last_price = midnight[-1]
    assert df.iloc[-1]["date"] == pd.Timestamp(last_ts, unit="ms").normalize() - pd.Timedelta(days=1)
    assert df.iloc[-1]["close"] == last_price


@responses.activate
def test_intraday_ohlc_parses_close_times(cg_client, fixture):
    responses.get(f"{BASE_URL}/coins/bitcoin/ohlc", json=fixture("coingecko_ohlc_btc_1d.json"))
    df = cg_client.intraday_ohlc("bitcoin", days=1)
    assert list(df.columns) == ["ts", "open", "high", "low", "close"]
    assert len(df) == 48
    assert (df["high"] >= df["low"]).all()


@responses.activate
def test_range_error_is_readable(cg_client, fixture):
    responses.get(f"{BASE_URL}/coins/bitcoin/market_chart", status=401,
                  json=fixture("coingecko_error_range.json"))
    with pytest.raises(SourceError, match="past 365 days") as err:
        cg_client.daily_history("bitcoin", days=400)
    assert err.value.status == 401
