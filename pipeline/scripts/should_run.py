"""Decide whether an automatic pipeline run should go ahead or skip as a duplicate.

The pipeline can be started by two schedulers (GitHub's own cron, which is unreliable, and
an external trigger), so both may fire for the same slot. Each automatic run calls this
first, after the concurrency lock, with the published meta.json on stdin:

    python scripts/should_run.py hourly < meta.json   # prints "run" or "skip: <reason>"

Rules:
- hourly: skip if data was published less than FRESH_MINUTES ago (any job).
- daily: skip if a daily (or backfill) run already published today (UTC).
- Anything unreadable means "run": a missing or broken meta.json must never block updates.
Manual runs from the Actions tab never call this.
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

FRESH_MINUTES = 40


def decide(job: str, meta: dict | None, now: datetime) -> str:
    if not meta:
        return "run"
    try:
        generated = datetime.fromisoformat(str(meta["generated_at"]).replace("Z", "+00:00"))
    except (KeyError, ValueError):
        return "run"
    age_min = (now - generated).total_seconds() / 60
    if job == "daily":
        if meta.get("job") in ("daily", "backfill") and generated.date() == now.date():
            return f"skip: a {meta.get('job')} run already published today ({meta['generated_at']})"
        return "run"
    if 0 <= age_min < FRESH_MINUTES:
        return f"skip: data published {age_min:.0f} min ago ({meta['generated_at']})"
    return "run"


def main(argv: list[str]) -> int:
    job = argv[1] if len(argv) > 1 else "hourly"
    try:
        meta = json.loads(sys.stdin.read() or "null")
    except json.JSONDecodeError:
        meta = None
    print(decide(job, meta if isinstance(meta, dict) else None, datetime.now(timezone.utc)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
