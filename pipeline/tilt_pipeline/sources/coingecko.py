"""CoinGecko Demo API: coin universe, current market data, daily history, intraday OHLC.

Free Demo plan: 10k calls/month, 100 calls/min, 1 year of history.
Attribution required on the site: "Data provided by CoinGecko".
"""
from __future__ import annotations

import pandas as pd

from .http import HttpClient

BASE_URL = "https://api.coingecko.com/api/v3"

MARKET_COLUMNS = [
    "coingecko_id", "symbol", "name", "rank", "price", "market_cap", "volume_24h",
    "high_24h", "low_24h", "change_pct_24h", "image_url", "last_updated",
]


class CoinGeckoClient:
    def __init__(self, api_key: str = "", http: HttpClient | None = None):
        headers = {"x-cg-demo-api-key": api_key} if api_key else {}
        # Demo: 100/min. Keyless public API is ~5/min, so pace it much slower.
        self.http = http or HttpClient(
            "coingecko", BASE_URL, headers=headers, min_interval=0.7 if api_key else 13.0
        )

    def ping(self) -> dict:
        return self.http.get_json("/ping")

    def markets(self, per_page: int = 100, vs: str = "usd") -> pd.DataFrame:
        """Top coins by market cap (one call for up to 250 coins)."""
        data = self.http.get_json(
            "/coins/markets",
            {"vs_currency": vs, "order": "market_cap_desc", "per_page": min(per_page, 250), "page": 1},
        )
        df = pd.DataFrame(data)
        if df.empty:
            return pd.DataFrame(columns=MARKET_COLUMNS)
        df = df.rename(
            columns={
                "id": "coingecko_id",
                "market_cap_rank": "rank",
                "current_price": "price",
                "total_volume": "volume_24h",
                "price_change_percentage_24h": "change_pct_24h",
                "image": "image_url",
            }
        )
        df["symbol"] = df["symbol"].str.upper()
        df["last_updated"] = pd.to_datetime(df["last_updated"], utc=True)
        return df[MARKET_COLUMNS]

    def daily_history(self, coin_id: str, days: int = 365, vs: str = "usd") -> pd.DataFrame:
        """Daily close, USD volume and market cap for completed UTC days.

        CoinGecko stamps daily points at 00:00 UTC; the point at midnight of day D+1
        is the close of day D (and its 24h volume), so dates shift back one day.
        The trailing point at the current time (a partial day) is dropped.
        """
        data = self.http.get_json(
            f"/coins/{coin_id}/market_chart",
            {"vs_currency": vs, "days": days, "interval": "daily"},
        )
        frames = {
            key: pd.DataFrame(data.get(key, []), columns=["ts", col]).set_index("ts")
            for key, col in [("prices", "close"), ("total_volumes", "usd_volume"),
                             ("market_caps", "market_cap")]
        }
        df = frames["prices"].join([frames["total_volumes"], frames["market_caps"]], how="left")
        if df.empty:
            return pd.DataFrame(columns=["date", "close", "usd_volume", "market_cap"])
        ts = pd.to_datetime(df.index, unit="ms", utc=True)
        df = df[ts == ts.normalize()].copy()  # midnight points only
        df["date"] = (pd.to_datetime(df.index, unit="ms", utc=True) - pd.Timedelta(days=1))
        df["date"] = df["date"].dt.tz_localize(None).dt.normalize()
        df = df.drop_duplicates("date", keep="last").reset_index(drop=True)
        return df[["date", "close", "usd_volume", "market_cap"]]

    def intraday_ohlc(self, coin_id: str, days: int = 7, vs: str = "usd") -> pd.DataFrame:
        """OHLC candles; `ts` is the candle close time.

        `days` must be 1, 7, 14, 30, 90, 180, 365 or max. Granularity is automatic:
        days=1 gives 30-minute candles, 7–30 gives 4-hour candles.
        """
        data = self.http.get_json(f"/coins/{coin_id}/ohlc", {"vs_currency": vs, "days": days})
        df = pd.DataFrame(data, columns=["ts", "open", "high", "low", "close"])
        df["ts"] = pd.to_datetime(df["ts"], unit="ms", utc=True)
        return df
