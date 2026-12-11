"""Local Parquet store plus a small JSON state file (cursors, run log).

Tables: universe, ohlcv, snapshots, news. Upserts are idempotent: writing the
same rows twice leaves the table unchanged.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd

TABLE_KEYS = {
    "universe": ["symbol"],
    "ohlcv": ["symbol", "date"],
    "snapshots": ["symbol", "snapshot_at"],
    "news": ["article_id"],
    "sentiment": ["article_id"],
}

MAX_RUNS_KEPT = 100


@dataclass(frozen=True)
class UpsertResult:
    added: int
    total: int


class Store:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def path(self, name: str) -> Path:
        return self.root / f"{name}.parquet"

    def read(self, name: str) -> pd.DataFrame:
        p = self.path(name)
        return pd.read_parquet(p) if p.exists() else pd.DataFrame()

    def write(self, name: str, df: pd.DataFrame) -> None:
        """Replace a table atomically."""
        tmp = self.path(name).with_suffix(".parquet.tmp")
        df.reset_index(drop=True).to_parquet(tmp, index=False)
        os.replace(tmp, self.path(name))

    def upsert(self, name: str, df: pd.DataFrame, keys: list[str] | None = None) -> UpsertResult:
        """Insert new rows and replace rows whose keys already exist."""
        keys = keys or TABLE_KEYS[name]
        existing = self.read(name)
        if df.empty:
            return UpsertResult(added=0, total=len(existing))
        if existing.empty:
            combined = df
        else:
            combined = pd.concat([existing, df.astype(existing.dtypes.to_dict(), errors="ignore")],
                                 ignore_index=True)
        combined = combined.drop_duplicates(keys, keep="last").sort_values(keys)
        self.write(name, combined)
        return UpsertResult(added=len(combined) - len(existing), total=len(combined))

    # --- state -------------------------------------------------------------

    @property
    def state_path(self) -> Path:
        return self.root / "state.json"

    def read_state(self) -> dict[str, Any]:
        return json.loads(self.state_path.read_text()) if self.state_path.exists() else {}

    def write_state(self, state: dict[str, Any]) -> None:
        tmp = self.state_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(state, indent=2, default=str))
        os.replace(tmp, self.state_path)

    def log_run(self, run: dict[str, Any]) -> None:
        state = self.read_state()
        state["runs"] = (state.get("runs", []) + [run])[-MAX_RUNS_KEPT:]
        self.write_state(state)
