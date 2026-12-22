"""A stand-in for the data source, so the tests never use the network."""

import json
from pathlib import Path

import httpx
import pytest

from racing.client import Client
from racing.importer import import_season

SAVED_RESPONSES = Path(__file__).parent / "racing/tests/saved_responses"


class FakeSource:
    """Gives the answers the real data source gave on 22 December 2026."""

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.waits: list[float] = []
        # What to give instead of the saved answer, by request number. The first one is 0.
        self.problems: dict[int, httpx.Response | Exception] = {}

    def client(self) -> Client:
        return Client(transport=httpx.MockTransport(self._answer), sleep=self.waits.append)

    def _answer(self, request: httpx.Request) -> httpx.Response:
        problem = self.problems.get(len(self.requests))
        self.requests.append(request)
        if isinstance(problem, Exception):
            raise problem
        return problem or httpx.Response(200, json=saved(request))


def saved(request: httpx.Request) -> dict:
    """Turns .../2026/results.json?offset=100 into the file results_2026_100.json."""
    *_, year, kind = request.url.path.removesuffix(".json").split("/")
    name = f"{kind}_{year}_{request.url.params['offset']}.json"
    return json.loads((SAVED_RESPONSES / name).read_text("utf-8"))


@pytest.fixture
def source() -> FakeSource:
    return FakeSource()


@pytest.fixture
def season_2026(db, source):
    """The whole 2026 season, imported from the saved responses."""
    import_season(2026, source.client())
