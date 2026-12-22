from dataclasses import replace
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from django.core.management import CommandError, call_command
from django.db.models import Count

from racing.client import ATTEMPTS, SourceError
from racing.importer import import_season
from racing.models import Driver, Race, RaceEntry, RaceResult, Season

pytestmark = pytest.mark.django_db

Status = Race.Status
AFTER_THE_SEASON = datetime(2026, 12, 22, tzinfo=UTC)


class Season2026:
    """The real 2026 season, in a form the tests can change before importing it."""

    def __init__(self, client):
        self.races = client.calendar(2026)
        self.rows = client.results(2026)

    def calendar(self, year):
        return self.races

    def results(self, year):
        return self.rows

    def change(self, name, **values):
        """Change one race on the calendar."""
        self.races = [replace(r, **values) if r.name == name else r for r in self.races]


@pytest.fixture
def season(source):
    return Season2026(source.client())


@pytest.fixture
def upcoming(season):
    """The same season before the first race."""
    season.rows = {}
    return season


def everything():
    """Every row of every race table, primary keys included."""
    tables = [Season, Driver, Race, RaceEntry, RaceResult]
    return {table.__name__: list(table.objects.order_by("pk").values()) for table in tables}


def test_imports_the_whole_season(source):
    report = import_season(2026, source.client(), now=AFTER_THE_SEASON)

    assert (report.races, report.new, report.results) == (23, 23, 23)
    races = Race.objects.annotate(
        result_count=Count("results", distinct=True), entry_count=Count("entries", distinct=True)
    )
    assert [race.round for race in races] == list(range(1, 24))
    assert {(race.result_count, race.entry_count) for race in races} == {(22, 22)}
    assert {race.status for race in races} == {Status.FINAL}

    abu_dhabi = Race.objects.get(name="Abu Dhabi Grand Prix")
    assert abu_dhabi.results.get(position=1).driver.ref == "max_verstappen"


def test_running_it_again_changes_nothing(source):
    import_season(2026, source.client(), now=AFTER_THE_SEASON)
    before = everything()

    report = import_season(2026, source.client(), now=AFTER_THE_SEASON + timedelta(days=30))

    assert (report.new, report.changed, report.cancelled, report.results) == (0, 0, 0, 0)
    assert everything() == before


def test_saves_nothing_when_the_source_fails_halfway(source):
    # Request 0 is the calendar and request 3 is the third page of results.
    source.problems = {3 + attempt: httpx.ReadTimeout("slow") for attempt in range(ATTEMPTS)}

    with pytest.raises(SourceError):
        import_season(2026, source.client())
    assert not any(everything().values())


def test_saves_nothing_when_the_data_contradicts_itself(season):
    """By the time this is noticed, the calendar and some results are already written."""
    season.rows["Atlantis Grand Prix"] = season.rows["Monaco Grand Prix"]

    with pytest.raises(SourceError, match="Atlantis"):
        import_season(2026, season)
    assert not any(everything().values())


def test_a_season_that_is_not_published_yet_is_left_alone(source):
    report = import_season(2027, source.client())

    assert str(report) == "2027: no races published yet. Nothing was changed."
    assert not Season.objects.exists()


def test_an_empty_calendar_does_not_cancel_the_season(upcoming):
    import_season(2026, upcoming)
    before = everything()

    upcoming.races = []
    import_season(2026, upcoming)

    assert everything() == before


def test_cancelled_races_do_not_mix_up_the_others(upcoming):
    """As in 2026, when the April races in Bahrain and Saudi Arabia were called off."""
    final_calendar = upcoming.races
    japan = final_calendar[2]
    bahrain = replace(japan, name="Bahrain Grand Prix", round=4)
    saudi_arabia = replace(japan, name="Saudi Arabian Grand Prix", round=5)
    later = [replace(race, round=race.round + 2) for race in final_calendar[3:]]
    upcoming.races = [*final_calendar[:3], bahrain, saudi_arabia, *later]
    import_season(2026, upcoming, now=datetime(2026, 3, 1, tzinfo=UTC))
    miami = Race.objects.get(name="Miami Grand Prix")
    assert miami.round == 6

    upcoming.races = final_calendar
    report = import_season(2026, upcoming, now=datetime(2026, 3, 20, tzinfo=UTC))

    assert (report.new, report.cancelled) == (0, 2)
    miami.refresh_from_db()  # Looks the race up by its primary key.
    assert (miami.name, miami.round, miami.status) == ("Miami Grand Prix", 4, Status.SCHEDULED)
    cancelled = Race.objects.filter(status=Status.CANCELLED)
    assert {(race.name, race.round) for race in cancelled} == {
        ("Bahrain Grand Prix", None),
        ("Saudi Arabian Grand Prix", None),
    }


def test_a_cancelled_race_can_come_back(upcoming):
    full_calendar = upcoming.races
    import_season(2026, upcoming)
    monaco = Race.objects.get(name="Monaco Grand Prix")

    upcoming.races = [race for race in full_calendar if race.name != monaco.name]
    import_season(2026, upcoming)
    monaco.refresh_from_db()
    assert (monaco.status, monaco.round) == (Status.CANCELLED, None)

    upcoming.races = full_calendar
    import_season(2026, upcoming)
    monaco.refresh_from_db()
    assert (monaco.status, monaco.round) == (Status.SCHEDULED, 6)


def test_new_results_stay_provisional_for_a_week(season):
    abu_dhabi = season.races[-1]
    two_hours_later = abu_dhabi.race_start + timedelta(hours=2)

    import_season(2026, season, now=two_hours_later)

    provisional = Race.objects.filter(status=Status.PROVISIONAL, provisional_at=two_hours_later)
    # Qatar started 6 days and 23 hours earlier, so its week is not over either.
    assert {race.name for race in provisional} == {"Qatar Grand Prix", "Abu Dhabi Grand Prix"}
    assert Race.objects.filter(status=Status.FINAL).count() == 21


def test_a_penalty_changes_one_race_only(season):
    name = "Abu Dhabi Grand Prix"
    import_season(2026, season, now=AFTER_THE_SEASON)
    before = everything()
    race_id = Race.objects.get(name=name).pk

    first, second, *others = season.rows[name]
    season.rows[name] = [replace(first, position=2), replace(second, position=1), *others]
    report = import_season(2026, season, now=AFTER_THE_SEASON)

    assert report.results == 1
    podium = RaceResult.objects.filter(race=race_id, position__lte=2).order_by("position")
    assert [result.driver.ref for result in podium] == [second.ref, first.ref]
    assert RaceResult.objects.filter(race=race_id).count() == 22

    def without_race(rows):
        return [row for row in rows if race_id not in (row["id"], row.get("race_id"))]

    after = everything()
    assert after["RaceEntry"] == before["RaceEntry"]
    assert without_race(after["Race"]) == without_race(before["Race"])
    others_before = [row for row in before["RaceResult"] if row["race_id"] != race_id]
    assert [row for row in after["RaceResult"] if row["race_id"] != race_id] == others_before


def test_the_lock_follows_qualifying_until_it_has_passed(upcoming):
    name = "Monaco Grand Prix"
    import_season(2026, upcoming, now=datetime(2026, 3, 1, tzinfo=UTC))
    original = Race.objects.get(name=name).qualifying_start

    # Moved while picks are still open: the lock moves too.
    moved = original + timedelta(hours=1)
    upcoming.change(name, qualifying_start=moved)
    import_season(2026, upcoming, now=original - timedelta(days=1))
    assert Race.objects.get(name=name).locks_at == moved

    # Moved again after picks were locked: they stay locked.
    upcoming.change(name, qualifying_start=moved + timedelta(days=1))
    import_season(2026, upcoming, now=moved + timedelta(minutes=1))
    race = Race.objects.get(name=name)
    assert race.qualifying_start == moved + timedelta(days=1)
    assert race.locks_at == moved


def test_a_race_without_a_timetable_is_saved_without_times(upcoming):
    upcoming.change("Monaco Grand Prix", qualifying_start=None, race_start=None)

    import_season(2026, upcoming)

    race = Race.objects.get(name="Monaco Grand Prix")
    assert (race.locks_at, race.race_start) == (None, None)


def test_the_command_reports_what_it_did(source, monkeypatch, capsys):
    monkeypatch.setattr("racing.importer.Client", source.client)

    call_command("import_season", "2026")

    assert capsys.readouterr().out == (
        "2026: 23 races on the calendar (23 new, 0 changed, 0 cancelled). Results saved for 23.\n"
    )


def test_the_command_can_leave_a_season_alone_that_is_already_here(source, monkeypatch, capsys):
    monkeypatch.setattr("racing.importer.Client", source.client)
    call_command("import_season", "2026", "--if-missing")
    requests = len(source.requests)

    call_command("import_season", "2026", "--if-missing")

    assert (Race.objects.count(), len(source.requests)) == (23, requests)
    assert capsys.readouterr().out.endswith("2026: already here. Nothing was changed.\n")


def test_the_command_fails_clearly(source, monkeypatch):
    monkeypatch.setattr("racing.importer.Client", source.client)
    source.problems = {0: httpx.Response(403)}

    with pytest.raises(CommandError, match="403.*Nothing was changed"):
        call_command("import_season", "2026")
