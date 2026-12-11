from datetime import date

import pytest
import responses

from tilt_pipeline.sources import SourceError
from tilt_pipeline.sources.kraken import BASE_URL, OHLC_COLUMNS


@responses.activate
def test_asset_pairs_splits_wsname(kraken_client, fixture):
    responses.get(f"{BASE_URL}/AssetPairs", json=fixture("kraken_asset_pairs.json"))
    df = kraken_client.asset_pairs()
    btc = df[df["pair"] == "XXBTZUSD"].iloc[0]
    assert (btc["base"], btc["quote"]) == ("XBT", "USD")
    assert set(df["quote"]) >= {"USD", "EUR", "USDT"}


@responses.activate
def test_daily_ohlc_drops_todays_unfinished_candle(kraken_client, fixture):
    responses.get(f"{BASE_URL}/OHLC", json=fixture("kraken_ohlc_xbtusd.json"))
    df = kraken_client.daily_ohlc("XXBTZUSD", today=date(2026, 12, 11))
    assert list(df.columns) == OHLC_COLUMNS
    assert df["date"].max().date() == date(2026, 12, 10)
    assert len(df) == 8
    assert df["close"].dtype == float


@responses.activate
def test_error_array_with_http_200_raises(kraken_client, fixture):
    responses.get(f"{BASE_URL}/OHLC", json=fixture("kraken_error.json"))
    with pytest.raises(SourceError, match="Unknown asset pair"):
        kraken_client.daily_ohlc("NOTAPAIR")


@responses.activate
def test_last_prices_one_call_for_many_pairs(kraken_client):
    responses.get(f"{BASE_URL}/Ticker", json={"error": [], "result": {
        "XXBTZUSD": {"c": ["90000.1", "0.01"]}, "SOLUSD": {"c": ["150.5", "1"]}}})
    prices = kraken_client.last_prices(["XXBTZUSD", "SOLUSD"])
    assert prices == {"XXBTZUSD": 90000.1, "SOLUSD": 150.5}
    assert responses.calls[0].request.params["pair"] == "XXBTZUSD,SOLUSD"
    assert kraken_client.last_prices([]) == {}
