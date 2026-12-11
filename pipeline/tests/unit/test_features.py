import numpy as np
import pandas as pd

from tilt_pipeline import features as F


def prices(symbols=("AAA", "BBB"), days=80, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for i, sym in enumerate(symbols):
        close = 100 * (i + 1) * np.exp(np.cumsum(rng.normal(0, 0.03, days)))
        vol = rng.uniform(1e6, 2e6, days)
        for d in range(days):
            rows.append((sym, pd.Timestamp("2026-01-01") + pd.Timedelta(days=d), close[d], vol[d]))
    return pd.DataFrame(rows, columns=["symbol", "date", "close", "usd_volume"])


def test_target_is_next_days_return_within_each_coin():
    f = F.build_features(prices())
    for _, g in f.groupby("symbol"):
        expected = g["close"].shift(-1) / g["close"] - 1
        pd.testing.assert_series_equal(g[F.TARGET], expected, check_names=False)
        assert np.isnan(g[F.TARGET].iloc[-1])  # last day: tomorrow unknown


def test_rolling_windows_do_not_cross_coins():
    f = F.build_features(prices())
    b = f[f["symbol"] == "BBB"].reset_index(drop=True)
    # first BBB rows must not borrow AAA's history
    assert b["return"].iloc[0] != b["return"].iloc[0]  # NaN
    assert b["usd_v_7d"].iloc[:7].isna().all()
    assert b["volatility_14"].iloc[:14].isna().all()
    assert b["momentum_14"].iloc[:21].isna().all()
    assert b["momentum_14"].iloc[21:].notna().all()
    assert b["drawdown"].iloc[0] == 0


def test_same_results_when_coins_computed_separately():
    both = F.build_features(prices())
    alone = F.build_features(prices(("BBB",), seed=0).assign(
        close=prices()["close"][prices()["symbol"] == "BBB"].to_numpy(),
        usd_volume=prices()["usd_volume"][prices()["symbol"] == "BBB"].to_numpy()))
    cols = F.MODEL_FEATURES + [F.TARGET]
    pd.testing.assert_frame_equal(both[both["symbol"] == "BBB"][cols].reset_index(drop=True),
                                  alone[cols].reset_index(drop=True))


def test_features_never_use_future_prices():
    base = prices()
    cutoff = pd.Timestamp("2026-02-15")
    changed = base.copy()
    future = changed["date"] > cutoff
    changed.loc[future, "close"] *= 3
    changed.loc[future, "usd_volume"] *= 5
    a, b = F.build_features(base), F.build_features(changed)
    cols = [c for c in F.MODEL_FEATURES if c not in ("sentiment", "market_sentiment")]
    past = a["date"] <= cutoff
    pd.testing.assert_frame_equal(a.loc[past, cols], b.loc[past, cols])
    # only the target on the cutoff day itself looks forward
    on_cutoff = a["date"] == cutoff
    assert not np.allclose(a.loc[on_cutoff, F.TARGET], b.loc[on_cutoff, F.TARGET])


def test_drawdown_and_weekly_return():
    df = pd.DataFrame({"symbol": "X", "date": pd.date_range("2026-01-01", periods=9),
                       "close": [100, 110, 99, 121, 121, 121, 121, 121, 110.0],
                       "usd_volume": 1e6})
    f = F.build_features(df)
    assert np.isclose(f["drawdown"].iloc[2], 99 / 110 - 1)
    assert f["drawdown"].iloc[3] == 0
    assert np.isclose(f["strev_weekly"].iloc[7], 121 / 100 - 1)


def test_sentiment_merge_fills_missing_days_with_zero():
    daily = pd.DataFrame({"symbol": ["AAA", "MARKET"], "date": ["2026-01-05", "2026-01-05"],
                          "sentiment": [0.4, -0.2], "n_articles": [3, 7]})
    f = F.build_features(prices(), daily)
    row = f[(f["symbol"] == "AAA") & (f["date"] == "2026-01-05")].iloc[0]
    assert (row["sentiment"], row["market_sentiment"], row["n_articles"]) == (0.4, -0.2, 3)
    other = f[(f["symbol"] == "BBB") & (f["date"] == "2026-01-05")].iloc[0]
    assert (other["sentiment"], other["market_sentiment"], other["n_articles"]) == (0.0, -0.2, 0)
    assert f["sentiment"].notna().all() and len(f) == len(prices())
