"""GNews search API (free plan): crypto news headlines.

Free plan: 100 requests/day (resets 00:00 UTC), 1 request/s, 10 articles per request,
12-hour delay, last 30 days only, content cut to 250 characters. Non-commercial use.
"""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import pandas as pd

from .http import HttpClient

BASE_URL = "https://gnews.io/api/v4"

ARTICLE_COLUMNS = [
    "article_id", "provider", "provider_id", "title", "description", "content", "url",
    "image_url", "published_at", "source_name", "source_url", "lang", "query", "fetched_at",
]


def normalise_url(url: str) -> str:
    """Drop fragments and utm_* tracking params so the same story hashes the same."""
    parts = urlsplit(url.strip())
    query = [(k, v) for k, v in parse_qsl(parts.query) if not k.lower().startswith("utm_")]
    path = parts.path.rstrip("/") or "/"
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), path, urlencode(query), ""))


def article_id(url: str) -> str:
    return hashlib.sha1(normalise_url(url).encode()).hexdigest()


def iso_z(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class GNewsClient:
    def __init__(self, api_key: str, http: HttpClient | None = None):
        self.http = http or HttpClient(
            "gnews", BASE_URL, params={"apikey": api_key}, min_interval=1.1
        )

    def search(
        self,
        query: str,
        since: datetime | None = None,
        until: datetime | None = None,
        max_articles: int = 10,
        lang: str = "en",
        now: datetime | None = None,
    ) -> pd.DataFrame:
        params = {
            "q": query,
            "lang": lang,
            "max": max_articles,
            "sortby": "publishedAt",
            "in": "title,description",
            "nullable": "content,image",
        }
        if since is not None:
            params["from"] = iso_z(since)
        if until is not None:
            params["to"] = iso_z(until)
        body = self.http.get_json("/search", params)

        rows = []
        for art in body.get("articles", []):
            url = art.get("url")
            if not url or not art.get("title"):
                continue
            source = art.get("source") or {}
            rows.append({
                "article_id": article_id(url),
                "provider": "gnews",
                "provider_id": art.get("id"),
                "title": art.get("title"),
                "description": art.get("description"),
                "content": art.get("content"),
                "url": url,
                "image_url": art.get("image"),
                "published_at": art.get("publishedAt"),
                "source_name": source.get("name"),
                "source_url": source.get("url"),
                "lang": art.get("lang", lang),
                "query": query,
            })
        df = pd.DataFrame(rows, columns=ARTICLE_COLUMNS)
        df["published_at"] = pd.to_datetime(df["published_at"], utc=True)
        df["fetched_at"] = pd.Timestamp(now or datetime.now(timezone.utc))
        return df
