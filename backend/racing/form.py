"""What was known before a race: the championship so far and the last podium."""

from collections import Counter, defaultdict
from dataclasses import dataclass

from .models import Race, RaceResult

POINTS = (25, 18, 15, 12, 10, 8, 6, 4, 2, 1)  # From 1st to 10th place. Sprints are not counted.


@dataclass(frozen=True)
class Form:
    points: dict[int, int]  # By driver id.
    order: list[int]  # Driver ids, championship leader first.
    last_podium: list[int]  # Driver ids from 1st to 3rd. Empty before the first race.


def form_before(race: Race) -> Form:
    results = (
        RaceResult.objects.filter(
            race__season=race.season_id,
            race__race_start__lt=race.race_start,
            position__isnull=False,
        )
        .order_by("race__race_start", "position")
        .values_list("race_id", "driver_id", "position")
    )

    points: Counter[int] = Counter()
    finishes: defaultdict[int, Counter[int]] = defaultdict(Counter)
    last_podium: list[int] = []
    for _, driver, position in results:
        if position == 1:
            last_podium = []
        if position <= 3:
            last_podium.append(driver)
        points[driver] += POINTS[position - 1] if position <= len(POINTS) else 0
        finishes[driver][position] += 1

    def rank(driver: int) -> tuple:
        # Equal points are split by who has more wins, then more second places, and so on.
        return -points[driver], [-finishes[driver][place] for place in range(1, 23)]

    return Form(dict(points), sorted(points, key=rank), last_podium)
