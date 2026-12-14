import pandas as pd

from tilt_pipeline.dedupe import dedupe_articles, title_key, trust_rank


def news(rows):
    df = pd.DataFrame(rows, columns=["article_id", "title", "source_name", "image_url", "published_at"])
    df["published_at"] = pd.to_datetime(df["published_at"], utc=True)
    return df


def test_title_key_ignores_case_accents_and_punctuation():
    assert title_key("Bitcoin hits $100K — again!") == title_key("bitcoin hits 100k again")
    assert title_key("Café crypto") == "cafe crypto"
    assert title_key(None) == "" and title_key(float("nan")) == ""


def test_trust_rank():
    assert trust_rank("Reuters") < trust_rank("CoinDesk") < trust_rank("Some Blog")
    assert trust_rank(None) == trust_rank("Some Blog")


def test_keeps_most_trusted_then_image_then_earliest():
    df = news([
        ["a", "Polymarket odds jump", "Local Paper", "x.jpg", "2026-12-01T01:00Z"],
        ["b", "Polymarket odds jump!", "CoinDesk", None, "2026-12-01T03:00Z"],
        ["c", "polymarket odds jump", "Other Paper", None, "2026-12-01T00:00Z"],
        ["d", "Ether falls", "Blog A", None, "2026-12-01T00:00Z"],
        ["e", "Ether falls", "Blog B", "y.jpg", "2026-12-01T05:00Z"],
        ["f", "Solana steady", "Blog A", None, "2026-12-01T02:00Z"],
        ["g", "Solana steady", "Blog B", None, "2026-12-01T01:00Z"],
    ])
    assert list(dedupe_articles(df)["article_id"]) == ["b", "e", "g"]


def test_same_title_far_apart_is_a_new_story_and_blank_titles_are_kept():
    df = news([
        ["a", "Weekly market wrap", "Blog", None, "2026-12-01T00:00Z"],
        ["b", "Weekly market wrap", "Blog", None, "2026-12-08T00:00Z"],
        ["c", "", "Blog", None, "2026-12-01T00:00Z"],
        ["d", None, "Blog", None, "2026-12-01T00:00Z"],
    ])
    assert list(dedupe_articles(df)["article_id"]) == ["a", "b", "c", "d"]


def test_empty_frame_passes_through():
    assert dedupe_articles(news([])).empty
