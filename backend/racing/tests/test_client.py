from datetime import UTC, datetime

import httpx
import pytest

from racing.client import ATTEMPTS, CalendarRace, SourceError


def test_reads_the_calendar(source):
    calendar = source.client().calendar(2026)

    assert [race.round for race in calendar] == list(range(1, 24))
    assert calendar[1] == CalendarRace(
        round=2,
        name="Chinese Grand Prix",
        circuit="Shanghai International Circuit",
        country="China",
        qualifying_start=datetime(2026, 3, 14, 7, tzinfo=UTC),
        race_start=datetime(2026, 3, 15, 7, tzinfo=UTC),
    )


def test_a_season_that_is_not_published_yet_is_empty(source):
    assert source.client().calendar(2027) == []


def test_reads_the_results_of_a_whole_season(source):
    results = source.client().results(2026)

    assert len(source.requests) == 6
    assert len(results) == 23
    # The Canadian Grand Prix starts on the first page and ends on the second.
    assert {len(rows) for rows in results.values()} == {22}


def test_only_classified_drivers_have_a_position(source):
    results = {row.ref: row for row in source.client().results(2026)["Australian Grand Prix"]}

    assert (results["russell"].position, results["russell"].status) == (1, "Finished")
    # The source gives these two positions 17 and 21, although neither was classified.
    assert (results["stroll"].position, results["stroll"].status) == (None, "Lapped")
    assert (results["piastri"].position, results["piastri"].status) == (None, "Did not start")


def test_follows_the_rules_of_the_source(source, settings):
    settings.APP_NAME, settings.APP_VERSION = "SomeApp", "9.9"

    source.client().results(2026)

    assert {request.headers["User-Agent"] for request in source.requests} == {"SomeApp/9.9"}
    # At most 4 requests a second.
    assert len(source.waits) == len(source.requests)
    assert min(source.waits) > 0.25


def test_gives_up_at_once_when_refused(source):
    source.problems = {0: httpx.Response(403)}

    with pytest.raises(SourceError, match="403"):
        source.client().calendar(2026)
    assert len(source.requests) == 1


def test_waits_as_long_as_it_is_told_to(source):
    source.problems = {0: httpx.Response(429, headers={"Retry-After": "17"})}

    assert len(source.client().calendar(2026)) == 23
    assert 17 in source.waits


def test_does_not_wait_for_an_hour(source):
    source.problems = {0: httpx.Response(429, headers={"Retry-After": "3600"})}

    with pytest.raises(SourceError, match="3600 seconds"):
        source.client().calendar(2026)
    assert len(source.requests) == 1
    assert 3600 not in source.waits


@pytest.mark.parametrize(
    "problem", [httpx.ReadTimeout("slow"), httpx.ConnectError("offline"), httpx.Response(503)]
)
def test_tries_again_after_a_passing_problem(source, problem):
    source.problems = {attempt: problem for attempt in range(ATTEMPTS - 1)}

    assert len(source.client().calendar(2026)) == 23


def test_stops_trying_in_the_end(source):
    source.problems = {attempt: httpx.ReadTimeout("slow") for attempt in range(ATTEMPTS)}

    with pytest.raises(SourceError, match="ReadTimeout"):
        source.client().calendar(2026)
    assert len(source.requests) == ATTEMPTS


def test_refuses_an_incomplete_list(source):
    page = {"limit": "100", "offset": "0", "total": "24", "RaceTable": {"Races": []}}
    source.problems = {0: httpx.Response(200, json={"MRData": page})}

    with pytest.raises(SourceError, match="0 of 24"):
        source.client().calendar(2026)


@pytest.mark.parametrize("body", ["<html>Maintenance</html>", "{}", "[]"])
def test_refuses_an_answer_that_is_not_race_data(source, body):
    source.problems = {0: httpx.Response(200, text=body)}

    with pytest.raises(SourceError, match="not race data"):
        source.client().calendar(2026)
