import pytest
import responses

from tilt_pipeline.sources import HttpClient, SourceError

BASE = "https://api.example.test"


def client(**kw):
    sleeps = []
    c = HttpClient("example", BASE, sleep=sleeps.append, backoff=1, **kw)
    return c, sleeps


@responses.activate
def test_retries_on_429_then_succeeds_and_honours_retry_after():
    responses.get(f"{BASE}/x", status=429, headers={"Retry-After": "3"})
    responses.get(f"{BASE}/x", json={"ok": True})
    c, sleeps = client()
    assert c.get_json("/x") == {"ok": True}
    assert c.stats.as_dict() == {"calls": 2, "retries": 1, "failures": 0}
    assert sleeps == [3.0]


@responses.activate
def test_gives_up_after_max_retries():
    for _ in range(3):
        responses.get(f"{BASE}/x", status=503)
    c, sleeps = client(max_retries=2)
    with pytest.raises(SourceError, match="gave up after 3 attempts"):
        c.get_json("/x")
    assert c.stats.calls == 3 and c.stats.failures == 1
    assert sleeps == [1, 2]  # exponential backoff


@responses.activate
def test_client_errors_are_not_retried_and_keep_status():
    responses.get(f"{BASE}/x", status=401, json={"errors": ["The API key doesn't match any account."]})
    c, _ = client()
    with pytest.raises(SourceError) as err:
        c.get_json("/x")
    assert err.value.status == 401
    assert "doesn't match any account" in str(err.value)
    assert c.stats.calls == 1


@responses.activate
def test_errors_never_include_query_params():
    responses.get(f"{BASE}/x", status=500)
    responses.get(f"{BASE}/x", status=500)
    c, _ = client(params={"apikey": "secret123"}, max_retries=1)
    with pytest.raises(SourceError) as err:
        c.get_json("/x", {"q": "bitcoin"})
    assert "secret123" not in str(err.value)
