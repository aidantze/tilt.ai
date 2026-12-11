import json
from pathlib import Path

import pytest

from tilt_pipeline.sources import (
    CoinGeckoClient,
    GNewsClient,
    HttpClient,
    KrakenClient,
    coingecko,
    gnews,
    kraken,
)

FIXTURES = Path(__file__).parent / "fixtures"


def load_fixture(name: str):
    return json.loads((FIXTURES / name).read_text())


@pytest.fixture
def fixture():
    return load_fixture


def _http(source, base, **kw):
    # No real sleeping or throttling in tests
    return HttpClient(source, base, sleep=lambda s: None, backoff=0, **kw)


@pytest.fixture
def cg_client():
    return CoinGeckoClient(
        "demo-key", http=_http("coingecko", coingecko.BASE_URL, headers={"x-cg-demo-api-key": "demo-key"})
    )


@pytest.fixture
def kraken_client():
    return KrakenClient(http=_http("kraken", kraken.BASE_URL))


@pytest.fixture
def gnews_client():
    return GNewsClient("k" * 32, http=_http("gnews", gnews.BASE_URL, params={"apikey": "k" * 32}))
