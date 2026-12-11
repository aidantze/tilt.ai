"""Settings loaded from the environment and pipeline/.env."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PIPELINE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_ENV_FILE = PIPELINE_DIR / ".env"


@dataclass(frozen=True)
class Settings:
    coingecko_api_key: str
    gnews_api_key: str
    hf_token: str
    gemini_api_key: str
    store_dir: Path
    top_n: int
    out_dir: Path = PIPELINE_DIR / "data" / "site"
    # Daily Gemini summary: off unless TILT_GEMINI_SUMMARY=1 (needs a free-tier key: a
    # project with billing enabled is charged for every call).
    gemini_summary: bool = False
    gemini_model: str = "gemini-2.5-flash"

    def __repr__(self) -> str:  # never print secrets
        return f"Settings(store_dir={self.store_dir!s}, out_dir={self.out_dir!s}, top_n={self.top_n})"


def load_settings(env_file: Path | None = DEFAULT_ENV_FILE) -> Settings:
    """Load settings; real environment variables (e.g. Actions secrets) win over .env."""
    if env_file is not None and env_file.exists():
        load_dotenv(env_file, override=False)

    store_dir = Path(os.getenv("TILT_STORE_DIR", "data/store"))
    if not store_dir.is_absolute():
        store_dir = PIPELINE_DIR / store_dir

    out_dir = Path(os.getenv("TILT_OUT_DIR", "data/site"))
    if not out_dir.is_absolute():
        out_dir = PIPELINE_DIR / out_dir

    return Settings(
        coingecko_api_key=os.getenv("COINGECKO_DEMO_API_KEY", "").strip(),
        gnews_api_key=os.getenv("GNEWS_API_KEY", "").strip(),
        hf_token=os.getenv("HF_TOKEN", "").strip(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        store_dir=store_dir,
        top_n=int(os.getenv("TILT_TOP_N", "50")),
        out_dir=out_dir,
        gemini_summary=os.getenv("TILT_GEMINI_SUMMARY", "").strip().lower() in ("1", "true", "yes"),
        gemini_model=os.getenv("GEMINI_MODEL", "").strip() or "gemini-2.5-flash",
    )
