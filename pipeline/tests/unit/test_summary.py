"""Daily Gemini summary: off by default, cached per UTC day, template on any failure.
Gemini is never called here; `call` is a fake."""
import json
from datetime import datetime, timezone

import pytest

from tilt_pipeline import export, summary
from tilt_pipeline.config import load_settings

from .test_export import NOW, store  # noqa: F401  (pytest fixture)

DAY1 = datetime(2026, 12, 11, 1, 0, tzinfo=timezone.utc)
DAY1_LATER = datetime(2026, 12, 11, 15, 0, tzinfo=timezone.utc)
DAY2 = datetime(2026, 12, 12, 1, 0, tzinfo=timezone.utc)
TEMPLATE = {"schema_version": "1.1.0", "as_of": "2026-12-11T01:00:00Z", "method": "template",
            "model": None, "headline": "Sentiment Neutral", "paragraphs": ["Numbers."],
            "key_points": [], "sources": []}
MARKET = {"as_of": "2026-12-11T01:00:00Z", "sentiment": {"latest": 0.1, "label": "Greed"},
          "breadth": {"up_24h": 30, "total": 50}, "top_gainers": [], "top_losers": []}
NEWS = [{"id": "a1", "title": "Bitcoin steadies", "url": "https://example.com/a1", "source": "Ex",
         "symbols": ["BTC"], "sentiment": {"compound": 0.2}}]
GOOD = {"headline": "Crypto mood turns slightly positive", "paragraphs": ["One.", "Two."],
        "key_points": ["30 of 50 coins rose"]}


def validate(doc):
    export.validate({"summary.json": doc})


def run(state, now=DAY1, enabled=True, key="k", call=None):
    calls = []

    def fake(api_key, model, payload):
        calls.append(payload)
        if isinstance(call, Exception):
            raise call
        return call if call is not None else GOOD

    doc = summary.choose(TEMPLATE, MARKET, NEWS, state, enabled=enabled, api_key=key,
                         model="m", now=now, validate=validate, call=fake)
    return doc, calls


def test_off_unless_enabled_and_keyed():
    assert run({}, enabled=False)[0] is TEMPLATE
    assert run({}, key="")[0] is TEMPLATE
    assert run({}, enabled=False)[1] == []


def test_writes_a_valid_document_and_caches_it_for_the_day():
    state = {}
    doc, calls = run(state)
    assert len(calls) == 1 and doc["method"] == "gemini" and doc["model"] == "m"
    assert doc["sources"] == [{"id": "a1", "title": "Bitcoin steadies", "url": "https://example.com/a1"}]
    assert calls[0]["headlines"][0]["title"] == "Bitcoin steadies"
    again, calls = run(state, now=DAY1_LATER)
    assert again == doc and calls == []          # hourly runs reuse it
    _, calls = run(state, now=DAY2)
    assert len(calls) == 1                       # a new day writes a new one


@pytest.mark.parametrize("bad", [RuntimeError("Gemini HTTP 429"), {"headline": "", "paragraphs": []},
                                 {"headline": "x", "paragraphs": ["p"] * 2, "key_points": "nope"}])
def test_failures_keep_the_template_and_retry_later(bad):
    state = {}
    doc, _ = run(state, call=bad)
    if isinstance(bad, dict) and bad.get("key_points") == "nope":
        assert doc["method"] == "gemini"          # bad key points are dropped, not fatal
    else:
        assert doc is TEMPLATE and summary.STATE_KEY not in state


def test_long_headline_is_trimmed():
    doc, _ = run({}, call={**GOOD, "headline": "word " * 60})
    assert len(doc["headline"]) <= 140


def test_export_uses_the_summariser(store, tmp_path):  # noqa: F811
    def summarise(template, market, news):
        assert template["method"] == "template" and "breadth" in market and news
        return {**template, "method": "gemini", "model": "fake", "headline": "From the model"}
    export.export(store, tmp_path / "site", now=NOW, summarise=summarise)
    out = json.loads((tmp_path / "site" / export.API_PATH / "summary.json").read_text())
    assert out["headline"] == "From the model" and out["method"] == "gemini"


def test_settings_default_off(monkeypatch):
    monkeypatch.delenv("TILT_GEMINI_SUMMARY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    s = load_settings(env_file=None)
    assert s.gemini_summary is False and s.gemini_model == "gemini-2.5-flash"
    monkeypatch.setenv("TILT_GEMINI_SUMMARY", "1")
    assert load_settings(env_file=None).gemini_summary is True
