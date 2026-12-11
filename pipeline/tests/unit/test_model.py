import numpy as np
import pandas as pd

from tilt_pipeline import model as M
from tilt_pipeline.features import MODEL_FEATURES, TARGET

CFG = M.WalkForward(min_train_days=30, retrain_every=5)


def frame(days=60, coins=3, seed=1):
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2026-01-01", periods=days)
    rows = []
    for c in range(coins):
        for d in dates:
            rows.append({"symbol": f"C{c}", "date": d, **{k: rng.normal() for k in MODEL_FEATURES},
                         TARGET: rng.normal(0, 0.02), "n_articles": 0})
    df = pd.DataFrame(rows)
    df.loc[df["date"] == dates[-1], TARGET] = np.nan  # latest day: target unknown
    return df


def test_walk_forward_only_predicts_after_first_window_and_includes_latest_day():
    f = frame()
    p = M.walk_forward_predict(f, CFG, models=("OLS",))
    dates = sorted(f["date"].unique())
    assert p["date"].min() == dates[30]
    assert p["date"].max() == dates[-1]
    assert p[p["date"] == dates[-1]][TARGET].isna().all()


def test_predictions_do_not_depend_on_future_targets():
    f = frame()
    p1 = M.walk_forward_predict(f, CFG, models=("OLS", "GBR"))
    cut = sorted(f["date"].unique())[40]  # a block boundary: 30 + 2*5
    g = f.copy()
    g.loc[g["date"] >= cut, TARGET] = 1.0  # rewrite every target from the cut on
    p2 = M.walk_forward_predict(g, CFG, models=("OLS", "GBR"))
    before = p1["date"] <= cut  # predictions up to the cut used models trained before it
    pd.testing.assert_frame_equal(p1.loc[before, ["OLS", "GBR"]], p2.loc[before, ["OLS", "GBR"]])
    assert not np.allclose(p1.loc[~before, "OLS"], p2.loc[~before, "OLS"])


def test_too_little_history_returns_empty():
    assert M.walk_forward_predict(frame(days=20), CFG).empty


def test_signal_needs_positive_prediction_and_no_bad_news():
    preds = pd.DataFrame({"symbol": ["A", "B", "C", "D"], "date": pd.Timestamp("2026-01-01"),
                          TARGET: 0.0, "OLS": [0.01, -0.01, 0.01, 0.01]})
    feats = pd.DataFrame({"symbol": ["A", "B", "C", "D"], "date": pd.Timestamp("2026-01-01"),
                          "sentiment": [0.0, 0.5, -0.4, -0.4], "n_articles": [0, 2, 3, 0]})
    s = M.signals(preds, feats, models=("OLS",))
    assert list(s["signal_OLS"]) == [1, 0, 0, 1]


def test_fit_quality():
    p = pd.DataFrame({TARGET: [0.01, -0.02, np.nan], "OLS": [0.01, 0.02, 0.5]})
    q = M.fit_quality(p, models=("OLS",))["OLS"]
    assert np.isclose(q["test_rmse"], np.sqrt((0 + 0.04 ** 2) / 2))
    assert q["direction_accuracy"] == 0.5
