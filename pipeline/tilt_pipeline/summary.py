"""Daily market summary written by Gemini, with the template summary as the fallback.

Off unless TILT_GEMINI_SUMMARY=1 (a repository variable in Actions) and GEMINI_API_KEY is
set. At most one successful call per UTC day: the result is cached in state.json and reused
by the hourly runs. Any failure (quota, timeout, odd output) keeps the template summary, so a
Gemini problem never blocks publishing.
"""
from __future__ import annotations

import json
import logging
from collections.abc import Callable
from datetime import datetime

import requests

log = logging.getLogger(__name__)

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
STATE_KEY = "ai_summary"
MAX_HEADLINES = 8

INSTRUCTIONS = """You write the daily market summary for TILT.ai, a crypto market research
dashboard that only displays information. Use only the numbers and headlines provided.
Rules:
- Neutral, factual, plain English for a general reader. Australian/British spelling.
- No investment advice, no recommendations to buy, sell or hold, no price predictions.
- Don't invent figures, causes or events that aren't in the input.
- headline: at most 120 characters.
- paragraphs: 2 or 3 short paragraphs, each under 70 words: the market mood from news
  sentiment, then price moves and breadth, then (optionally) the main news themes.
- key_points: up to 4 short factual bullet points.
"""

RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "headline": {"type": "STRING"},
        "paragraphs": {"type": "ARRAY", "items": {"type": "STRING"}},
        "key_points": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["headline", "paragraphs", "key_points"],
}


def facts(market: dict, news: list[dict]) -> dict:
    """The compact input Gemini sees: sentiment, breadth, movers and recent headlines."""
    keep = lambda rows: [{k: r.get(k) for k in ("symbol", "name", "close", "return_1d")} for r in rows[:3]]
    return {
        "as_of": market.get("as_of"),
        "sentiment": market.get("sentiment"),
        "breadth": market.get("breadth"),
        "top_gainers_24h": keep(market.get("top_gainers") or []),
        "top_losers_24h": keep(market.get("top_losers") or []),
        "headlines": [{"title": a["title"], "source": a.get("source"),
                       "sentiment": a["sentiment"]["compound"], "coins": a.get("symbols")}
                      for a in news[:MAX_HEADLINES]],
    }


def call_gemini(api_key: str, model: str, payload: dict, timeout: float = 30) -> dict:
    """One generateContent call returning the parsed JSON object (raises on any problem)."""
    body = {
        "systemInstruction": {"parts": [{"text": INSTRUCTIONS}]},
        "contents": [{"role": "user", "parts": [{"text": json.dumps(payload, default=str)}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 800,
                             "responseMimeType": "application/json",
                             "responseSchema": RESPONSE_SCHEMA},
    }
    resp = requests.post(API.format(model=model), json=body, timeout=timeout,
                         headers={"x-goog-api-key": api_key})
    if not resp.ok:
        raise RuntimeError(f"Gemini HTTP {resp.status_code}")
    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)


def to_document(out: dict, template: dict, model: str, news: list[dict]) -> dict:
    """Shape Gemini's answer like summary.json, trimming anything over the schema's limits."""
    paragraphs = [p.strip() for p in out.get("paragraphs", []) if isinstance(p, str) and p.strip()][:4]
    headline = str(out.get("headline", "")).strip()
    if not headline or not paragraphs:
        raise ValueError("empty headline or paragraphs")
    if len(headline) > 140:
        headline = headline[:139].rsplit(" ", 1)[0] + "…"
    points = [{"text": p.strip(), "refs": []} for p in out.get("key_points", [])
              if isinstance(p, str) and p.strip()][:6]
    return {
        **template, "method": "gemini", "model": model, "headline": headline,
        "paragraphs": paragraphs, "key_points": points,
        "sources": [{"id": a["id"], "title": a["title"], "url": a["url"]} for a in news[:5]],
    }


def choose(template: dict, market: dict, news: list[dict], state: dict, *, enabled: bool,
           api_key: str, model: str, now: datetime, validate: Callable[[dict], None],
           call: Callable[..., dict] = call_gemini) -> dict:
    """Today's Gemini summary (cached or new), else the template. Updates `state` in place."""
    if not (enabled and api_key):
        return template
    today = now.strftime("%Y-%m-%d")
    cached = state.get(STATE_KEY)
    if cached and cached.get("date") == today:
        return cached["doc"]
    try:
        doc = to_document(call(api_key, model, facts(market, news)), template, model, news)
        validate(doc)
    except Exception as exc:  # noqa: BLE001 - any failure falls back to the template
        log.warning("Gemini summary skipped: %s", str(exc)[:200])
        return template
    state[STATE_KEY] = {"date": today, "doc": doc}
    return doc

