"""Kraken public market data (no key): USD pairs and daily OHLC candles.

Kraken returns up to 720 committed candles plus the current, unfinished one.
Errors come back as HTTP 200 with a non-empty `error` array.
"""
from __future__ import annotations

from datetime import date, datetime, timezone

import pandas as pd

from .http import HttpClient, SourceError

BASE_URL = "https://api.kraken.com/0/public"

OHLC_COLUMNS = ["date", "open", "high", "low", "close", "vwap", "volume", "trades"]


class KrakenClient:
    def __init__(self, http: HttpClient | None = None):
        self.http = http or HttpClient("kraken", BASE_URL, min_interval=1.0)

    def _get(self, path: str, params: dict | None = None) -> dict:
        body = self.http.get_json(path, params)
        if body.get("error"):
            raise SourceError("kraken", "; ".join(body["error"]))
        return body["result"]

    def server_time(self) -> dict:
        return self._get("/Time")

    def asset_pairs(self) -> pd.DataFrame:
        """All tradeable pairs with their base/quote from `wsname` (e.g. XBT/USD)."""
        result = self._get("/AssetPairs")
        rows = []
        for pair, info in result.items():
            wsname = info.get("wsname")
            if not wsname or pair.endswith(".d"):
                continue
            base, _, quote = wsname.partition("/")
            rows.append({"pair": pair, "altname": info.get("altname"), "wsname": wsname,
                         "base": base, "quote": quote})
        return pd.DataFrame(rows, columns=["pair", "altname", "wsname", "base", "quote"])

    def last_prices(self, pairs: list[str]) -> dict[str, float]:
        """Last trade price per pair, in one call."""
        if not pairs:
            return {}
        result = self._get("/Ticker", {"pair": ",".join(pairs)})
        return {pair: float(info["c"][0]) for pair, info in result.items()}

    def daily_ohlc(
        self, pair: str, since: datetime | None = None, today: date | None = None
    ) -> pd.DataFrame:
        """Committed daily candles for `pair` (today's unfinished candle is dropped)."""
        params: dict = {"pair": pair, "interval": 1440}
        if since is not None:
            params["since"] = int(since.timestamp())
        result = self._get("/OHLC", params)
        key = next((k for k in result if k != "last"), None)
        rows = result.get(key, []) if key else []
        df = pd.DataFrame(rows, columns=["time", *OHLC_COLUMNS[1:]])
        if df.empty:
            return pd.DataFrame(columns=OHLC_COLUMNS)
        df["date"] = pd.to_datetime(df["time"], unit="s")
        for col in ["open", "high", "low", "close", "vwap", "volume"]:
            df[col] = df[col].astype(float)
        df["trades"] = df["trades"].astype(int)
        today = today or datetime.now(timezone.utc).date()
        df = df[df["date"] < pd.Timestamp(today)]
        return df[OHLC_COLUMNS].reset_index(drop=True)
