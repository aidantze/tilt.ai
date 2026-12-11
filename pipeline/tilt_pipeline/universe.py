"""Which coins we track, and how each maps across providers.

The universe is the top N coins by market cap from CoinGecko, minus stablecoins,
wrapped/staked tokens and tokenised real-world assets, each mapped to its Kraken
USD pair where Kraken lists one.
"""
from __future__ import annotations

import re

import pandas as pd

STABLECOINS = {
    "USD", "USDT", "USDC", "TUSD", "BUSD", "PAX", "USDP", "GUSD", "DAI", "SUSD", "USDN",
    "FRAX", "USDX", "USDJ", "XUSD", "USDD", "UST", "USTC", "EUR", "EURT", "EURS", "EUROC",
    "SEUR", "AEUR", "EURC", "AGEUR", "PAR", "PYUSD", "USD1", "USDE", "USDS", "RLUSD",
    "USDG", "USDF", "OUSD", "BFUSD", "FDUSD", "GHO", "CRVUSD", "LUSD", "USDB", "USYC",
    "USDY", "EURSAFO", "USDTB", "USR", "DEUSD",
}
WRAPPED_OR_STAKED = {
    "WBTC", "WETH", "WBNB", "WSTETH", "WUSDC", "WUSDT", "WCRO", "WFTM", "WTRX", "WCELO",
    "WFIL", "WGLMR", "WXRP", "WLTC", "WSOL", "WADA", "STETH", "WEETH", "EETH", "CBBTC",
    "WBETH", "RETH", "METH", "CBETH", "JITOSOL", "MSOL", "BSOL", "JUPSOL", "LBTC",
    "SOLVBTC", "TBTC", "BTCB", "RSETH", "EZETH", "SFRXETH", "OSETH", "SAVAX", "STHYPE",
    "KHYPE", "WHYPE", "BNSOL", "LSETH", "SUSDE", "SUSDS", "WBT",
}
# Tokenised gold, treasuries, funds and loans: not crypto assets for this dashboard
REAL_WORLD_ASSETS = {"XAUT", "PAXG", "BUIDL", "FIGR_HELOC", "OUSG", "USTB", "BENJI", "KAU"}

EXCLUDED = STABLECOINS | WRAPPED_OR_STAKED | REAL_WORLD_ASSETS

# CoinGecko symbol -> Kraken base asset name
KRAKEN_ALIASES = {"BTC": "XBT", "DOGE": "XDG"}

UNIVERSE_COLUMNS = ["symbol", "coingecko_id", "name", "rank", "kraken_pair"]

_ALNUM = re.compile(r"^[A-Z0-9]+$")


def is_excluded(symbol: str, price: float | None = None) -> bool:
    s = symbol.upper()
    if s in EXCLUDED or "USD" in s or not _ALNUM.match(s):
        return True
    # Catch new dollar stablecoins we haven't listed yet
    return price is not None and 0.985 <= price <= 1.015


def kraken_usd_pairs(pairs: pd.DataFrame) -> dict[str, str]:
    """Kraken base asset (e.g. XBT) -> USD pair name (e.g. XXBTZUSD)."""
    usd = pairs[pairs["quote"] == "USD"]
    return dict(zip(usd["base"], usd["pair"]))


# A tracked coin stays until it falls out of the top (top_n + KEEP_BUFFER) eligible coins;
# a new coin joins once it reaches the top top_n. Stops coins near the cut-off flipping in
# and out every day.
KEEP_BUFFER = 10


def build_universe(markets: pd.DataFrame, kraken_pairs: pd.DataFrame, top_n: int = 50,
                   previous: set[str] | None = None, buffer: int = KEEP_BUFFER) -> pd.DataFrame:
    m = markets.dropna(subset=["rank"]).sort_values("rank")
    keep = [not is_excluded(sym, price) for sym, price in zip(m["symbol"], m["price"])]
    m = m[keep].drop_duplicates("symbol", keep="first").reset_index(drop=True)
    in_top = m.index < top_n
    stays = (m.index < top_n + buffer) & m["symbol"].isin(previous or set())
    m = m[in_top | stays].copy()

    lookup = kraken_usd_pairs(kraken_pairs)
    m["kraken_pair"] = pd.Series(
        [lookup.get(KRAKEN_ALIASES.get(s, s)) for s in m["symbol"]], index=m.index, dtype=object
    )
    m["rank"] = m["rank"].astype(int)
    return m[UNIVERSE_COLUMNS].reset_index(drop=True)


def drop_mismatched_kraken_pairs(
    universe: pd.DataFrame, markets: pd.DataFrame, kraken_prices: dict[str, float],
    tolerance: float = 0.2,
) -> tuple[pd.DataFrame, list[str]]:
    """Unmap Kraken pairs whose price disagrees with CoinGecko's by more than `tolerance`.

    Tickers aren't unique across exchanges (Kraken's M is not CoinGecko's MemeCore), so a
    symbol match alone could attach another asset's candles to a coin.
    """
    prices = dict(zip(markets["coingecko_id"], markets["price"]))
    kept, dropped = [], []
    for row in universe.itertuples():
        pair = row.kraken_pair if isinstance(row.kraken_pair, str) else None
        if pair is not None:
            cg, kr = prices.get(row.coingecko_id), kraken_prices.get(pair)
            ratio = kr / cg if cg and kr else None
            if ratio is None or not (1 - tolerance) <= ratio <= 1 / (1 - tolerance):
                why = f"price is {ratio:.2f}x CoinGecko's" if ratio else "has no comparable price"
                dropped.append(f"{row.symbol}: Kraken {pair} {why}")
                pair = None
        kept.append(pair)
    out = universe.copy()
    out["kraken_pair"] = pd.Series(kept, index=out.index, dtype=object)
    return out, dropped
