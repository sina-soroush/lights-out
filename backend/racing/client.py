"""The only file that talks to the race data source, the Jolpica F1 API.

Their rules (https://github.com/jolpica/jolpica-f1/tree/main/docs):

* name the app in the User-Agent header, or requests are refused with a 403;
* stay under 4 requests a second and 500 an hour;
* after a 429, wait for as long as the Retry-After header says.
"""

import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

import httpx
from django.conf import settings

BASE_URL = "https://api.jolpi.ca/ergast/f1/"
PAGE_SIZE = 100  # The most they send at once.
PAUSE = 0.3  # Seconds before every request, to stay under 4 a second.
TIMEOUT = 15
ATTEMPTS = 3
LONGEST_WAIT = 60  # If they ask for more than this, give up and leave it for the next run.


class SourceError(Exception):
    """The data source did not give a usable answer."""


@dataclass(frozen=True)
class CalendarRace:
    round: int
    name: str
    circuit: str
    country: str
    qualifying_start: datetime | None
    race_start: datetime | None


@dataclass(frozen=True)
class DriverResult:
    ref: str
    code: str
    given_name: str
    family_name: str
    number: int | None
    team: str
    position: int | None  # None when the driver was not classified.
    status: str


class Client:
    def __init__(
        self,
        transport: httpx.BaseTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self._sleep = sleep
        self._http = httpx.Client(
            base_url=BASE_URL,
            headers={"User-Agent": f"{settings.APP_NAME}/{settings.APP_VERSION}"},
            timeout=TIMEOUT,
            transport=transport,
        )

    def calendar(self, year: int) -> list[CalendarRace]:
        """The season's races, or an empty list while the source has not published them."""
        races = self._all_pages(f"{year}/races.json", count=lambda race: 1)
        return [_calendar_race(race) for race in races]

    def results(self, year: int) -> dict[str, list[DriverResult]]:
        """The results of every finished race in the season, by race name."""
        races = self._all_pages(f"{year}/results.json", count=lambda race: len(race["Results"]))
        results: dict[str, list[DriverResult]] = {}
        for race in races:
            # A page can end in the middle of a race. The rest of it is on the next page.
            results.setdefault(race["raceName"], []).extend(map(_driver_result, race["Results"]))
        return results

    def _all_pages(self, path: str, count: Callable[[dict], int]) -> list[dict]:
        """Every page of a list. `count` tells how many of the listed rows a race stands for."""
        races: list[dict] = []
        offset, total = 0, 1
        while offset < total:
            page = self._get(path, limit=PAGE_SIZE, offset=offset)
            races += page["RaceTable"]["Races"]
            offset += int(page["limit"])  # They may send fewer rows than we asked for.
            total = int(page["total"])
        received = sum(map(count, races))
        if received != total:
            raise SourceError(f"The data source sent {received} of {total} rows for {path}.")
        return races

    def _get(self, path: str, **params: int) -> dict:
        problem = ""
        for attempt in range(1, ATTEMPTS + 1):
            self._sleep(PAUSE)
            wait = 2**attempt
            try:
                response = self._http.get(path, params=params)
            except httpx.TransportError as error:  # No connection, or no answer in time.
                problem = type(error).__name__
            else:
                if response.status_code == 200:
                    return _content(response)
                problem = f"HTTP {response.status_code}"
                if response.status_code == 429:
                    wait = _retry_after(response) or wait
                elif response.status_code < 500:
                    # Asking again won't help. A 403 usually means a missing or blocked app name.
                    raise SourceError(f"The data source refused {path} ({problem}).")
            if wait > LONGEST_WAIT:
                raise SourceError(f"The data source asks us to wait {wait} seconds ({problem}).")
            if attempt < ATTEMPTS:
                self._sleep(wait)
        raise SourceError(f"The data source failed {ATTEMPTS} times for {path} ({problem}).")


def _content(response: httpx.Response) -> dict:
    try:
        return response.json()["MRData"]
    except (ValueError, KeyError, TypeError) as error:
        raise SourceError("The data source sent something that is not race data.") from error


def _retry_after(response: httpx.Response) -> int | None:
    seconds = response.headers.get("Retry-After", "")
    return int(seconds) if seconds.isdigit() else None


def _start(session: dict | None) -> datetime | None:
    """A session's start. The time can be missing until the timetable is known."""
    if not session or "time" not in session:
        return None
    return datetime.fromisoformat(f"{session['date']}T{session['time']}")


def _calendar_race(race: dict) -> CalendarRace:
    return CalendarRace(
        round=int(race["round"]),
        name=race["raceName"],
        circuit=race["Circuit"]["circuitName"],
        country=race["Circuit"]["Location"]["country"],
        qualifying_start=_start(race.get("Qualifying")),
        race_start=_start(race),
    )


def _driver_result(row: dict) -> DriverResult:
    driver = row["Driver"]
    number = driver.get("permanentNumber")
    # "position" is a number even for drivers who retired. Only "positionText" tells them apart.
    place = row["positionText"]
    return DriverResult(
        ref=driver["driverId"],
        code=driver.get("code", ""),
        given_name=driver["givenName"],
        family_name=driver["familyName"],
        number=int(number) if number else None,
        team=row["Constructor"]["name"],
        position=int(place) if place.isdigit() else None,
        status=row["status"],
    )
