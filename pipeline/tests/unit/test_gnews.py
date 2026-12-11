from datetime import datetime, timezone

import pytest
import responses

from tilt_pipeline.sources import SourceError
from tilt_pipeline.sources.gnews import ARTICLE_COLUMNS, BASE_URL, article_id, normalise_url


@responses.activate
def test_search_parses_articles_and_skips_untitled(gnews_client, fixture):
    responses.get(f"{BASE_URL}/search", json=fixture("gnews_search.json"))
    since = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    df = gnews_client.search("bitcoin OR crypto", since=since)

    assert list(df.columns) == ARTICLE_COLUMNS
    assert len(df) == 2
    assert df.iloc[0]["source_name"] == "Example News"
    assert str(df["published_at"].dt.tz) == "UTC"
    assert df["image_url"].isna().iloc[1]

    params = responses.calls[0].request.params
    assert params["from"] == "2026-12-09T12:00:00Z"
    assert params["q"] == "bitcoin OR crypto"
    assert params["sortby"] == "publishedAt"


def test_article_id_ignores_tracking_params_fragments_and_trailing_slash():
    a = article_id("https://Example.com/markets/story/?utm_source=x&ref=home#top")
    b = article_id("https://example.com/markets/story?ref=home")
    assert a == b
    assert normalise_url("https://example.com/") == "https://example.com/"


@responses.activate
def test_quota_error(gnews_client):
    responses.get(f"{BASE_URL}/search", status=403,
                  json={"errors": ["Your daily quota of 100 requests is used up."]})
    with pytest.raises(SourceError, match="daily quota") as err:
        gnews_client.search("bitcoin")
    assert err.value.status == 403
