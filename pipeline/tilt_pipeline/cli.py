"""Command line entry point.

    python -m tilt_pipeline backfill [--days 365] [--news-days 30] [--skip-news]
    python -m tilt_pipeline ingest --job hourly|daily
    python -m tilt_pipeline process [--skip-model] [--no-hf] [--rescore]
    python -m tilt_pipeline export [--out DIR]
    python -m tilt_pipeline check-keys
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

from . import checks, export, ingest, process, summary
from .config import Settings, load_settings
from .sources import CoinGeckoClient, GNewsClient, KrakenClient, SourceError
from .store import Store

log = logging.getLogger("tilt_pipeline")


def make_clients(settings: Settings) -> ingest.Clients:
    if not settings.coingecko_api_key:
        log.warning("COINGECKO_DEMO_API_KEY not set: using the keyless API (~5 calls/min, slow)")
    return ingest.Clients(
        coingecko=CoinGeckoClient(settings.coingecko_api_key),
        kraken=KrakenClient(),
        gnews=GNewsClient(settings.gnews_api_key) if settings.gnews_api_key else None,
    )


def _finish_run(store: Store, clients: ingest.Clients, job: str, started: float,
                results: list[ingest.StepResult]) -> int:
    run = {
        "job": job,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "seconds": round(time.monotonic() - started, 1),
        "calls": clients.call_stats(),
        "steps": {r.name: {"added": r.rows_added, "total": r.rows_total,
                           "warnings": r.warnings} for r in results},
    }
    store.log_run(run)
    print(json.dumps(run, indent=2))
    return 0


def publish(store: Store, settings: Settings, job: str, step_warnings: list[str]) -> int:
    """Run data checks, then export api/v1. A failed check leaves the old files in place."""
    result = checks.check_store(store)
    for w in result.warnings:
        log.warning("check: %s", w)
    if not result.ok:
        for e in result.errors:
            log.error("check failed: %s", e)
        return 1
    state = store.read_state()
    before = state.get(summary.STATE_KEY)

    def summarise(template: dict, market: dict, news: list[dict]) -> dict:
        return summary.choose(template, market, news, state, enabled=settings.gemini_summary,
                              api_key=settings.gemini_api_key, model=settings.gemini_model,
                              now=datetime.now(timezone.utc),
                              validate=lambda d: export.validate({"summary.json": d}))

    meta = export.export(store, settings.out_dir, job=job,
                         warnings=step_warnings + result.warnings, summarise=summarise)
    if state.get(summary.STATE_KEY) != before:
        store.write_state(state)
    log.info("exported %d files to %s", len(meta["files"]) + 1, settings.out_dir / export.API_PATH)
    return 0


def cmd_backfill(args, settings: Settings) -> int:
    store, clients, started = Store(settings.store_dir), make_clients(settings), time.monotonic()
    universe = ingest.refresh_universe(store, clients, settings.top_n)
    results = [ingest.backfill_prices(store, clients, universe, days=args.days)]
    if not args.skip_news:
        results.append(ingest.backfill_news(store, clients, universe, days=args.news_days))
    return _finish_run(store, clients, "backfill", started, results)


def cmd_ingest(args, settings: Settings) -> int:
    store, clients, started = Store(settings.store_dir), make_clients(settings), time.monotonic()
    results = []
    if args.job == "daily":
        universe = ingest.refresh_universe(store, clients, settings.top_n)
        results.append(ingest.backfill_new_coins(store, clients, universe))
    else:
        universe = ingest.load_universe(store)
    snap_result, snapshot = ingest.snapshot_markets(store, clients, universe)
    results.append(snap_result)
    if args.job == "daily":
        results.append(ingest.update_daily_candles(store, clients, universe, snapshot))
    results.append(ingest.fetch_news(store, clients, universe))
    results.append(process.score_news(store, settings.hf_token))
    if args.job == "daily":
        results.append(ingest.prune_news(store))
        results.append(process.run_model(store))
    _finish_run(store, clients, args.job, started, results)
    warnings = [w for r in results for w in r.warnings]
    return publish(store, settings, args.job, warnings)


def cmd_export(args, settings: Settings) -> int:
    if args.out:
        from dataclasses import replace
        settings = replace(settings, out_dir=args.out.resolve())
    return publish(Store(settings.store_dir), settings, "manual", [])


def cmd_process(args, settings: Settings) -> int:
    """Score news and rerun the model on what's already stored (no API calls)."""
    store, started = Store(settings.store_dir), time.monotonic()
    results = [process.score_news(store, settings.hf_token, use_hf=not args.no_hf,
                                  rescore=args.rescore)]
    if not args.skip_model:
        results.append(process.run_model(store))
    run = {"job": "process", "seconds": round(time.monotonic() - started, 1),
           "steps": {r.name: {"added": r.rows_added, "total": r.rows_total,
                              "warnings": r.warnings} for r in results}}
    print(json.dumps(run, indent=2))
    model_state = store.read_state().get("model")
    if model_state and not args.skip_model:
        print(json.dumps({k: model_state[k] for k in ("test_window", "metrics", "fit")},
                         indent=2))
    return 0


def cmd_check_keys(args, settings: Settings) -> int:
    """Report which keys are set and whether each provider accepts them.
    Prints only set/missing and status codes, never the key values."""

    def probe(name: str, fn) -> str:
        try:
            fn()
            return "ok"
        except SourceError as exc:
            return f"FAILED ({exc})"
        except requests.RequestException as exc:
            return f"FAILED ({type(exc).__name__})"

    def http_status(url: str, headers: dict) -> str:
        try:
            resp = requests.get(url, headers=headers, timeout=20)
        except requests.RequestException as exc:
            return f"FAILED ({type(exc).__name__})"
        return "ok" if resp.ok else f"FAILED (HTTP {resp.status_code})"

    rows = [("Kraken (no key)", "n/a", probe("kraken", KrakenClient().server_time))]
    cg = settings.coingecko_api_key
    rows.append(("CoinGecko Demo", "set" if cg else "missing",
                 probe("coingecko", CoinGeckoClient(cg).ping) if cg else "skipped"))
    gn = settings.gnews_api_key
    # One real search: costs 1 of the 100 daily GNews requests
    rows.append(("GNews", "set" if gn else "missing",
                 probe("gnews", lambda: GNewsClient(gn).search("bitcoin", max_articles=1))
                 if gn else "skipped"))
    hf = settings.hf_token
    rows.append(("Hugging Face token", "set" if hf else "missing",
                 http_status("https://huggingface.co/api/whoami-v2",
                             {"Authorization": f"Bearer {hf}"}) if hf else "skipped"))
    gm = settings.gemini_api_key
    rows.append(("Gemini", "set" if gm else "missing",
                 http_status("https://generativelanguage.googleapis.com/v1beta/models",
                             {"x-goog-api-key": gm}) if gm else "skipped"))

    width = max(len(r[0]) for r in rows)
    for name, present, status in rows:
        print(f"{name:<{width}}  {present:<8}  {status}")
    required_ok = all(r[2] == "ok" for r in rows[:3])
    return 0 if required_ok else 1


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="tilt_pipeline", description="tilt.ai data pipeline")
    p.add_argument("-v", "--verbose", action="store_true")
    sub = p.add_subparsers(dest="command", required=True)

    b = sub.add_parser("backfill", help="first load: universe, daily price history, recent news")
    b.add_argument("--days", type=int, default=365, help="days of price history (max 365 free)")
    b.add_argument("--news-days", type=int, default=30, help="days of news (max 30 free)")
    b.add_argument("--skip-news", action="store_true")
    b.set_defaults(func=cmd_backfill)

    i = sub.add_parser("ingest", help="incremental update")
    i.add_argument("--job", choices=["hourly", "daily"], required=True)
    i.set_defaults(func=cmd_ingest)

    pr = sub.add_parser("process", help="score news and rerun the model on stored data")
    pr.add_argument("--skip-model", action="store_true")
    pr.add_argument("--no-hf", action="store_true", help="VADER only, skip the local HF model")
    pr.add_argument("--rescore", action="store_true", help="rescore every article")
    pr.set_defaults(func=cmd_process)

    e = sub.add_parser("export", help="check the store and write api/v1 JSON")
    e.add_argument("--out", type=Path, help="output folder (default data/site)")
    e.set_defaults(func=cmd_export)

    k = sub.add_parser("check-keys", help="check which API keys are set and accepted")
    k.set_defaults(func=cmd_check_keys)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    # urllib3 debug logs include full URLs, which can contain the GNews key
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    try:
        return args.func(args, load_settings())
    except (SourceError, RuntimeError, export.ExportError) as exc:
        log.error("%s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
