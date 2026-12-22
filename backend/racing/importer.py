"""Copies a season from the data source into our tables."""

import hashlib
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta

from django.db import transaction
from django.utils import timezone

from .client import CalendarRace, Client, DriverResult, SourceError
from .models import Driver, Race, RaceEntry, RaceResult, Season

# For this long after a race, a penalty can still change its result.
CORRECTION_WINDOW = timedelta(days=7)


@dataclass
class Report:
    """What an import did, in numbers of races."""

    year: int
    races: int
    new: int = 0
    changed: int = 0
    cancelled: int = 0
    results: int = 0

    def __str__(self):
        if not self.races:
            return f"{self.year}: no races published yet. Nothing was changed."
        return (
            f"{self.year}: {self.races} races on the calendar "
            f"({self.new} new, {self.changed} changed, {self.cancelled} cancelled). "
            f"Results saved for {self.results}."
        )


def import_season(year: int, client: Client | None = None, now: datetime | None = None) -> Report:
    """Bring our copy of a season up to date. Running it again changes nothing.

    Everything is downloaded before anything is saved, and saved in one transaction, so a
    failure leaves the tables as they were.
    """
    client = client or Client()
    now = now or timezone.now()

    calendar = client.calendar(year)
    report = Report(year, races=len(calendar))
    if not calendar:
        return report
    results = client.results(year)

    with transaction.atomic():
        # The lock makes a second import of the same season wait until this one is done.
        season, _ = Season.objects.select_for_update().get_or_create(year=year)
        races = _save_calendar(season, calendar, now, report)
        drivers = _save_drivers(results)
        for name, rows in results.items():
            if name not in races:
                raise SourceError(f"The data source has results for {name} but no such race.")
            _save_results(races[name], rows, drivers, now, report)
    return report


def _save_calendar(
    season: Season, calendar: list[CalendarRace], now: datetime, report: Report
) -> dict[str, Race]:
    """Save the calendar and return its races by name.

    Races are matched by name, never by round. When a race is cancelled, the source deletes it
    and renumbers the ones after it: in 2026, Miami went from round 6 to round 4.
    """
    known = {race.name: race for race in season.races.all()}
    races = {}
    for info in calendar:
        race = known.pop(info.name, None) or Race(season=season)
        races[info.name] = race

        already_locked = race.locks_at is not None and race.locks_at <= now
        if already_locked and race.qualifying_start != info.qualifying_start:
            # Players can already see each other's picks, so a new time must not reopen them.
            race.lock_override = race.locks_at

        values = asdict(info)
        if race.status == Race.Status.CANCELLED:
            values["status"] = Race.Status.SCHEDULED
        if any(getattr(race, field) != value for field, value in values.items()):
            if race.pk:
                report.changed += 1
            else:
                report.new += 1
            for field, value in values.items():
                setattr(race, field, value)
            race.save()

    for race in known.values():  # What is left is no longer on the calendar.
        if race.status == Race.Status.SCHEDULED:
            race.status = Race.Status.CANCELLED
            race.round = None
            race.save()
            report.cancelled += 1
    return races


def _save_drivers(results: dict[str, list[DriverResult]]) -> dict[str, Driver]:
    """Save every driver in the results and return them by the source's id."""
    rows = {row.ref: row for race_rows in results.values() for row in race_rows}
    Driver.objects.bulk_create(
        [
            Driver(
                ref=row.ref,
                code=row.code,
                given_name=row.given_name,
                family_name=row.family_name,
                number=row.number,
            )
            for row in rows.values()
        ],
        update_conflicts=True,
        unique_fields=["ref"],
        update_fields=["code", "given_name", "family_name", "number"],
    )
    return Driver.objects.in_bulk(rows, field_name="ref")


def _save_results(
    race: Race,
    rows: list[DriverResult],
    drivers: dict[str, Driver],
    now: datetime,
    report: Report,
) -> None:
    results_hash = _hash(rows)
    if results_hash == race.results_hash:
        return

    RaceEntry.objects.bulk_create(
        [RaceEntry(race=race, driver=drivers[row.ref], team_name=row.team) for row in rows],
        update_conflicts=True,
        unique_fields=["race", "driver"],
        update_fields=["team_name"],
    )
    race.results.all().delete()
    RaceResult.objects.bulk_create(
        RaceResult(
            race=race,
            driver=drivers[row.ref],
            position=row.position,
            status_text=row.status,
        )
        for row in rows
    )

    race.results_hash = results_hash
    if race.race_start and race.race_start + CORRECTION_WINDOW <= now:
        race.status = Race.Status.FINAL
    else:
        race.status = Race.Status.PROVISIONAL
        race.provisional_at = race.provisional_at or now
    race.save()
    report.results += 1


def _hash(rows: list[DriverResult]) -> str:
    """Changes when any driver's team, position or status does, whatever order they come in."""
    lines = sorted(f"{row.ref}|{row.team}|{row.position}|{row.status}" for row in rows)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()
