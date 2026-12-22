import pytest
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.db.models import F
from rest_framework.test import APIClient

from racing.models import Race, RaceResult

pytestmark = pytest.mark.django_db
RACES = "/api/v1/demo/races"


@pytest.fixture
def api():
    cache.clear()  # Forget how many requests earlier tests made.
    return APIClient()


@pytest.fixture
def monaco(season_2026):
    return Race.objects.get(name="Monaco Grand Prix")


def play(api, race, *picks):
    return api.post(
        f"{RACES}/{race.pk}/play", dict(zip(("p1", "p2", "p3"), picks, strict=False)), format="json"
    )


def finishers(race):
    in_order = race.results.order_by(F("position").asc(nulls_last=True))
    return list(in_order.values_list("driver_id", flat=True))


def test_lists_the_whole_season_in_order(api, season_2026):
    races = api.get(RACES).json()

    assert [race["round"] for race in races] == list(range(1, 24))
    assert set(races[0]) == {"id", "round", "name", "country", "circuit", "race_start"}


def test_a_race_lists_its_drivers_with_the_championship_leader_first(api, monaco):
    drivers = api.get(f"{RACES}/{monaco.pk}").json()["drivers"]

    points = [driver["points"] for driver in drivers]
    assert len(drivers) == 22
    assert points == sorted(points, reverse=True) and points[0] > 0
    assert set(drivers[0]) == {
        "id",
        "code",
        "given_name",
        "family_name",
        "number",
        "team",
        "points",
    }


def test_the_result_is_not_given_away_before_playing(api, monaco):
    text = api.get(f"{RACES}/{monaco.pk}").text + api.get(RACES).text

    assert "position" not in text and "status" not in text and "results" not in text


def test_a_perfect_podium_scores_20(api, monaco):
    answer = play(api, monaco, *finishers(monaco)[:3]).json()

    assert (answer["total"], answer["places"], answer["bonus"]) == (20, [5, 5, 5], 5)


def test_the_answer_has_every_driver_in_finishing_order(api, monaco):
    order = finishers(monaco)
    answer = play(api, monaco, order[0], order[2], order[5]).json()

    assert (answer["total"], answer["places"]) == (7, [5, 2, 0])
    assert len(answer["results"]) == 22
    positions = [result["position"] for result in answer["results"]]
    classified = [position for position in positions if position]
    assert classified == list(range(1, len(classified) + 1))
    assert positions[len(classified) :] == [None] * (22 - len(classified))


def test_compares_with_two_simple_strategies_except_in_the_first_race(api, monaco):
    first = Race.objects.get(round=1)

    rivals = play(api, monaco, *finishers(monaco)[:3]).json()["rivals"]

    assert [rival["strategy"] for rival in rivals] == ["championship", "last_podium"]
    assert play(api, first, *finishers(first)[:3]).json()["rivals"] == []


def test_refuses_picks_that_are_not_three_drivers_of_the_race(api, monaco):
    first, second, third, *_ = finishers(monaco)
    did_not_race = RaceResult.objects.exclude(driver__in=finishers(monaco)).first().driver_id

    assert play(api, monaco, first, second).status_code == 400
    assert play(api, monaco, first, second, second).status_code == 400
    assert play(api, monaco, first, second, did_not_race).status_code == 400
    assert play(api, monaco, first, second, "Leclerc").status_code == 400


def test_only_finished_races_can_be_played(api, monaco):
    monaco.status = Race.Status.PROVISIONAL
    monaco.save()

    assert api.get(f"{RACES}/{monaco.pk}").status_code == 404
    assert play(api, monaco, 1, 2, 3).status_code == 404


def test_nothing_is_saved_and_no_cookie_is_set(api, monaco):
    before = RaceResult.objects.count(), Race.objects.count()
    answer = play(api, monaco, *finishers(monaco)[:3])

    assert (RaceResult.objects.count(), Race.objects.count()) == before
    assert Session.objects.count() == 0 and not answer.cookies


def test_the_cdn_may_keep_the_races_but_no_mistakes_and_no_plays(api, monaco):
    kept = [api.get(RACES), api.get(f"{RACES}/{monaco.pk}")]
    fresh = [api.get(f"{RACES}/0"), play(api, monaco, *finishers(monaco)[:3])]

    assert all("s-maxage=86400" in answer["Cache-Control"] for answer in kept)
    assert not any(answer.has_header("Vary") for answer in kept)
    assert [answer.status_code for answer in fresh] == [404, 200]
    assert not any(answer.has_header("Cache-Control") for answer in fresh)


def test_too_many_plays_in_a_minute_are_refused(api, monaco):
    for _ in range(60):
        assert play(api, monaco).status_code == 400

    assert play(api, monaco).status_code == 429
