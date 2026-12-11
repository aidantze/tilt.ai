"""The duplicate-run guard used by automatic pipeline runs (scripts/should_run.py)."""
import importlib.util
from datetime import datetime, timezone
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "should_run", Path(__file__).resolve().parents[2] / "scripts" / "should_run.py")
should_run = importlib.util.module_from_spec(spec)
spec.loader.exec_module(should_run)
decide = should_run.decide

NOW = datetime(2026, 12, 11, 12, 30, tzinfo=timezone.utc)


def meta(at: str, job: str = "hourly") -> dict:
    return {"generated_at": at, "job": job}


def test_hourly_skips_only_when_data_is_fresh():
    assert decide("hourly", meta("2026-12-11T12:10:00Z"), NOW).startswith("skip")
    assert decide("hourly", meta("2026-12-11T11:40:00Z"), NOW) == "run"   # 50 min old


def test_daily_skips_only_if_a_daily_ran_today():
    assert decide("daily", meta("2026-12-11T00:45:00Z", "daily"), NOW).startswith("skip")
    assert decide("daily", meta("2026-12-11T12:25:00Z", "hourly"), NOW) == "run"
    assert decide("daily", meta("2026-12-10T23:50:00Z", "daily"), NOW) == "run"   # yesterday


def test_unreadable_meta_never_blocks():
    assert decide("hourly", None, NOW) == "run"
    assert decide("hourly", {"job": "hourly"}, NOW) == "run"
    assert decide("daily", {"generated_at": "nonsense"}, NOW) == "run"


def test_future_timestamp_does_not_skip():
    assert decide("hourly", meta("2026-12-11T13:30:00Z"), NOW) == "run"
