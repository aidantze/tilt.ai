import numpy as np
import pandas as pd
import pytest

from tilt_pipeline import sentiment as S


@pytest.fixture(scope="module")
def vader():
    return S.VaderScorer()


def test_multiword_lexicon_terms_now_match(vader):
    assert vader.join_phrases("Bitcoin hits an all-time high") == "Bitcoin hits an all_time_high"
    assert vader.score("Bitcoin hits an all time high")[3] > 0.3
    assert vader.score("Dead cat bounce before another leg down")[3] < 0


def test_negation_is_kept(vader):
    assert vader.score("Analysts are bullish")[3] > 0
    assert vader.score("Analysts are not bullish")[3] < 0


def test_labels():
    assert [S.label_for(x) for x in (-0.8, -0.2, 0.0, 0.2, 0.8)] == \
        ["Extreme Fear", "Fear", "Neutral", "Greed", "Extreme Greed"]
    assert S.label_for(float("nan")) == "Neutral"


class FakeHF:
    model_name = "fake"
    available = True

    def score(self, texts):
        return [(0.9, 0.05, 0.05) if "rally" in t else (0.1, 0.8, 0.1) for t in texts]


NEWS = pd.DataFrame({
    "article_id": ["a", "b"],
    "title": ["Bitcoin rally extends", "Exchange hacked"],
    "description": ["", "Funds stolen"],
    "published_at": pd.to_datetime(["2026-12-10T05:00Z", "2026-12-10T23:00Z"]),
})


def test_score_articles_averages_vader_and_hf(vader):
    s = S.score_articles(NEWS, vader, FakeHF())
    a = s.set_index("article_id").loc["a"]
    assert np.isclose(a["comp_hf"], S.compound_from_probs(0.9, 0.05, 0.05))
    assert np.isclose(a["comp_avg"], (a["comp_vr"] + a["comp_hf"]) / 2)
    assert s.set_index("article_id").loc["b", "comp_avg"] < 0


def test_score_articles_without_hf_uses_vader(vader):
    s = S.score_articles(NEWS, vader, None)
    assert s["comp_hf"].isna().all()
    assert np.allclose(s["comp_avg"], s["comp_vr"]) and s["hf_model"].isna().all()


def test_daily_sentiment_per_symbol_and_day(vader):
    s = S.score_articles(NEWS, vader, FakeHF())
    tags = pd.DataFrame({"article_id": ["a", "b", "b"], "symbol": ["BTC", "BTC", "MARKET"],
                         "is_macro": False})
    d = S.daily_sentiment(tags, s, NEWS).set_index("symbol")
    assert d.loc["BTC", "n_articles"] == 2
    assert np.isclose(d.loc["BTC", "sentiment"], s["comp_avg"].mean())
    assert d.loc["MARKET", "date"] == pd.Timestamp("2026-12-10")


@pytest.mark.slow
def test_local_hf_model_scores_headlines():
    hf = S.HFScorer()
    assert hf.available
    pos, neg = hf.score(["Company profit soars to record", "Company files for bankruptcy"])
    assert pos[0] > pos[1] and neg[1] > neg[0]
