import pandas as pd

from tilt_pipeline.universe import (
    UNIVERSE_COLUMNS,
    build_universe,
    drop_mismatched_kraken_pairs,
    is_excluded,
)


def markets(rows):
    return pd.DataFrame(rows, columns=["coingecko_id", "symbol", "name", "rank", "price"])


PAIRS = pd.DataFrame(
    [("XXBTZUSD", "XBT", "USD"), ("XDGUSD", "XDG", "USD"), ("SOLUSD", "SOL", "USD"),
     ("XXBTZEUR", "XBT", "EUR")],
    columns=["pair", "base", "quote"],
)


def test_excludes_stablecoins_wrapped_rwa_and_odd_symbols():
    assert is_excluded("USDT") and is_excluded("WBTC") and is_excluded("PAXG")
    assert is_excluded("FIGR_HELOC")          # not alphanumeric
    assert is_excluded("RLUSD")               # contains USD
    assert is_excluded("NEWSTABLE", 1.0004)   # pegged to $1
    assert not is_excluded("BTC", 90_000)


def test_build_universe_maps_kraken_aliases_and_keeps_top_n():
    m = markets([
        ("bitcoin", "BTC", "Bitcoin", 1, 90_000), ("tether", "USDT", "Tether", 2, 1.0),
        ("solana", "SOL", "Solana", 3, 150), ("dogecoin", "DOGE", "Dogecoin", 4, 0.2),
        ("hyperliquid", "HYPE", "Hyperliquid", 5, 30), ("ripple", "XRP", "XRP", 6, 2.0),
    ])
    u = build_universe(m, PAIRS, top_n=4)
    assert list(u.columns) == UNIVERSE_COLUMNS
    assert list(u["symbol"]) == ["BTC", "SOL", "DOGE", "HYPE"]
    pairs = dict(zip(u["symbol"], u["kraken_pair"]))
    assert pairs["BTC"] == "XXBTZUSD"   # BTC -> XBT, USD quote not EUR
    assert pairs["DOGE"] == "XDGUSD"    # DOGE -> XDG
    assert pairs["HYPE"] is None


def test_duplicate_symbols_keep_highest_ranked():
    m = markets([("real-coin", "ABC", "Real", 5, 10), ("copycat", "ABC", "Copy", 40, 0.1)])
    u = build_universe(m, PAIRS)
    assert list(u["coingecko_id"]) == ["real-coin"]


def test_real_market_fixture_drops_non_coins(fixture):
    m = pd.DataFrame(fixture("coingecko_markets.json")).rename(
        columns={"id": "coingecko_id", "market_cap_rank": "rank", "current_price": "price"})
    m["symbol"] = m["symbol"].str.upper()
    u = build_universe(m, PAIRS, top_n=50)
    for bad in ["USDT", "USDC", "FIGR_HELOC", "XAUT", "PAXG", "BUIDL", "USYC", "WBT"]:
        assert bad not in set(u["symbol"])
    assert {"BTC", "ETH", "SOL", "XRP", "DOGE"} <= set(u["symbol"])


def test_mismatched_kraken_prices_are_unmapped():
    universe = pd.DataFrame({
        "symbol": ["BTC", "M", "SOL", "XRP"], "coingecko_id": ["bitcoin", "memecore", "solana", "ripple"],
        "name": ["Bitcoin", "MemeCore", "Solana", "XRP"], "rank": [1, 2, 3, 4],
        "kraken_pair": ["XXBTZUSD", "MUSD", "SOLUSD", None],
    })
    mk = pd.DataFrame({"coingecko_id": ["bitcoin", "memecore", "solana", "ripple"],
                       "price": [90_000.0, 1.0, 150.0, 2.0]})
    kraken_prices = {"XXBTZUSD": 89_500.0, "MUSD": 2.21}  # SOL missing from ticker
    out, dropped = drop_mismatched_kraken_pairs(universe, mk, kraken_prices)
    pairs = dict(zip(out["symbol"], out["kraken_pair"]))
    assert pairs == {"BTC": "XXBTZUSD", "M": None, "SOL": None, "XRP": None}
    assert len(dropped) == 2 and dropped[0].startswith("M: Kraken MUSD price is 2.21x")


def test_tracked_coins_stay_within_buffer_and_new_ones_need_top_n():
    m = pd.DataFrame({"coingecko_id": [f"c{i}" for i in range(8)],
                      "symbol": [f"C{i}" for i in range(8)], "name": [f"Coin {i}" for i in range(8)],
                      "rank": range(1, 9), "price": 5.0})
    # C3 was tracked and slipped to 4th (outside top 3 but inside 3 + 2): it stays
    u = build_universe(m, PAIRS, top_n=3, previous={"C0", "C1", "C3", "C6"}, buffer=2)
    assert list(u["symbol"]) == ["C0", "C1", "C2", "C3"]  # C6 is beyond the buffer: dropped
    # nothing tracked before: plain top 3
    assert list(build_universe(m, PAIRS, top_n=3)["symbol"]) == ["C0", "C1", "C2"]
