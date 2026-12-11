"""Shared HTTP client: retries, backoff, throttling and call counting.

Error messages never include request URLs or params, because some providers
(GNews) take the API key as a query parameter.
"""
from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import requests

log = logging.getLogger(__name__)

RETRY_STATUSES = {429, 500, 502, 503, 504}


class SourceError(RuntimeError):
    def __init__(self, source: str, message: str, status: int | None = None):
        self.source = source
        self.status = status
        prefix = f"{source} HTTP {status}" if status else source
        super().__init__(f"{prefix}: {message}")


@dataclass
class CallStats:
    calls: int = 0
    retries: int = 0
    failures: int = 0

    def as_dict(self) -> dict[str, int]:
        return {"calls": self.calls, "retries": self.retries, "failures": self.failures}


class HttpClient:
    def __init__(
        self,
        source: str,
        base_url: str,
        *,
        headers: dict[str, str] | None = None,
        params: dict[str, str] | None = None,
        timeout: float = 30,
        max_retries: int = 4,
        backoff: float = 2.0,
        min_interval: float = 0.0,
        session: requests.Session | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self.source = source
        self.base_url = base_url.rstrip("/")
        self.headers = {"User-Agent": "tilt.ai-pipeline", **(headers or {})}
        self.params = params or {}
        self.timeout = timeout
        self.max_retries = max_retries
        self.backoff = backoff
        self.min_interval = min_interval
        self.session = session or requests.Session()
        self.sleep = sleep
        self.stats = CallStats()
        self._last_call = 0.0

    def _throttle(self) -> None:
        if self.min_interval and self._last_call:
            wait = self.min_interval - (time.monotonic() - self._last_call)
            if wait > 0:
                self.sleep(wait)
        self._last_call = time.monotonic()

    def get_json(self, path: str, params: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}/{path.lstrip('/')}"
        merged = {**self.params, **(params or {})}
        last_problem = "no attempts made"

        for attempt in range(self.max_retries + 1):
            self._throttle()
            self.stats.calls += 1
            try:
                resp = self.session.get(
                    url, params=merged, headers=self.headers, timeout=self.timeout
                )
            except requests.RequestException as exc:
                # str(exc) can contain the full URL (and a key), so log the type only
                last_problem = f"{type(exc).__name__} on /{path.lstrip('/')}"
                wait = self.backoff * 2**attempt
            else:
                if resp.status_code not in RETRY_STATUSES:
                    if not resp.ok:
                        self.stats.failures += 1
                        raise SourceError(self.source, error_message(resp), resp.status_code)
                    return resp.json()
                last_problem = f"HTTP {resp.status_code} on /{path.lstrip('/')}"
                wait = retry_after(resp) or self.backoff * 2**attempt

            if attempt < self.max_retries:
                self.stats.retries += 1
                log.warning("%s: %s, retrying in %.1fs", self.source, last_problem, wait)
                self.sleep(wait)

        self.stats.failures += 1
        raise SourceError(self.source, f"gave up after {self.max_retries + 1} attempts ({last_problem})")


def retry_after(resp: requests.Response) -> float | None:
    value = resp.headers.get("Retry-After")
    try:
        return min(float(value), 120.0) if value else None
    except ValueError:
        return None


def error_message(resp: requests.Response) -> str:
    """Pull a readable message out of the error bodies our providers use."""
    try:
        body = resp.json()
    except ValueError:
        return resp.text[:200] or resp.reason
    if isinstance(body, dict):
        # CoinGecko: {"error": {"status": {"error_message": ...}}} or {"status": {...}}
        status = (body.get("error") or {}).get("status") if isinstance(body.get("error"), dict) else None
        status = status or body.get("status")
        if isinstance(status, dict) and status.get("error_message"):
            return str(status["error_message"])[:300]
        # GNews: {"errors": [...]} or {"errors": {"q": ...}}
        errors = body.get("errors") or body.get("error")
        if isinstance(errors, list):
            return "; ".join(map(str, errors))[:300]
        if isinstance(errors, dict):
            return "; ".join(f"{k}: {v}" for k, v in errors.items())[:300]
        if isinstance(errors, str):
            return errors[:300]
    return str(body)[:200]
