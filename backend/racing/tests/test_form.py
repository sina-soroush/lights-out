import json
from collections import Counter
from itertools import permutations
from statistics import mean

import pytest

from conftest import SAVED_RESPONSES
from game.scoring import score
from racing.form import form_before
from racing.models import Driver, Race

pytestmark = pytest.mark.django_db


def podium(race):
    return list(race.results.filter(position__lte=3).values_list("driver_id", flat=True))


def test_nothing_is_known_before_the_first_race(season_2026):
    form = form_before(Race.objects.get(round=1))

    assert (form.points, form.order, form.last_podium) == ({}, [], [])


def test_points_match_the_ones_the_source_gives(season_2026):
    """The source lists the points of every result. We don't store them, so we work them out."""
    last = Race.objects.get(round=23)
    expected = Counter()
    for page in SAVED_RESPONSES.glob("results_2026_*.json"):
        for race in json.loads(page.read_text("utf-8"))["MRData"]["RaceTable"]["Races"]:
            for row in race["Results"] if race["raceName"] != last.name else []:
                expected[row["Driver"]["driverId"]] += int(float(row["points"]))

    points = form_before(last).points

    names = dict(Driver.objects.values_list("id", "ref"))
    assert Counter({names[driver]: total for driver, total in points.items()}) == expected


def test_the_last_podium_is_the_one_of_the_race_before(season_2026):
    form = form_before(Race.objects.get(round=9))

    assert form.last_podium == podium(Race.objects.get(round=8))


def test_simple_strategies_score_what_the_plan_says(season_2026):
    """Section 2.3 of the plan. These totals are why the rules are what they are."""
    championship = last_podium = random = 0
    for race in Race.objects.filter(round__gte=2):
        form, result = form_before(race), podium(race)
        championship += score(form.order[:3], result).total
        last_podium += score(form.last_podium, result).total
        random += mean(score(picks, result).total for picks in permutations(form.order[:6], 3))

    assert (championship, last_podium, round(random)) == (104, 103, 83)
