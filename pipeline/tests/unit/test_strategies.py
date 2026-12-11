import numpy as np
import pandas as pd

from tilt_pipeline import strategies as S
from tilt_pipeline.features import TARGET


def test_metrics_on_known_series():
    r = pd.Series([0.10, -0.05, 0.02, -0.10])
    m = S.metrics(r)
    assert np.isclose(m["total_return"], 1.1 * 0.95 * 1.02 * 0.9 - 1)
    assert np.isclose(m["ann_return"], r.mean() * 365)
    assert np.isclose(m["ann_vol"], r.std() * np.sqrt(365))
    assert np.isclose(m["max_drawdown"], (1.1 * 0.95 * 1.02 * 0.9) / 1.1 - 1)
    assert m["hit_rate"] == 0.5 and m["days"] == 4


def test_metrics_handle_no_losses_and_empty():
    assert S.metrics(pd.Series([0.01, 0.02]))["sortino"] is None
    assert S.metrics(pd.Series([], dtype=float)) == {}


def test_daily_returns_split_equally_and_charge_cost_on_changes():
    d1, d2 = pd.Timestamp("2026-01-01"), pd.Timestamp("2026-01-02")
    sig = pd.DataFrame({"symbol": ["A", "B", "A", "B"], "date": [d1, d1, d2, d2],
                        TARGET: [0.10, -0.10, 0.02, 0.04], "signal_OLS": [1, 0, 1, 1]})
    r = S.daily_returns(sig, models=("OLS",), cost_bps=10)
    assert np.isclose(r.loc[d1, "EW"], 0.0)
    assert np.isclose(r.loc[d1, "OLS"], (0.10 - 0.001 + 0) / 2)   # bought A
    assert np.isclose(r.loc[d2, "OLS"], (0.02 + 0.04 - 0.001) / 2)  # kept A, bought B


def test_equity_curve_and_rolling():
    r = pd.DataFrame({"EW": [0.1, -0.1, 0.0]})
    assert np.allclose(S.equity_curves(r)["EW"], [1.1, 0.99, 0.99])
    assert S.rolling_stats(r, window=2)["vol"]["EW"].notna().sum() == 2
