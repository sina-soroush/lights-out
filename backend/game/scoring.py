"""The scoring rules, used by both the demo and the real game."""

from collections.abc import Sequence
from dataclasses import dataclass

EXACT = 5  # The right driver in the right place.
ON_PODIUM = 2  # A podium driver in the wrong place.
PERFECT_BONUS = 5  # All three in the right place.


@dataclass(frozen=True)
class Score:
    places: tuple[int, ...]  # Points for the first, second and third pick.
    bonus: int

    @property
    def total(self) -> int:
        return sum(self.places) + self.bonus


def score(picks: Sequence[int], podium: Sequence[int]) -> Score:
    """Score three picks. Both arguments are driver ids in the order 1st, 2nd, 3rd."""
    places = tuple(
        EXACT if pick == driver else ON_PODIUM if pick in podium else 0
        for pick, driver in zip(picks, podium, strict=True)
    )
    return Score(places, bonus=PERFECT_BONUS if places == (EXACT,) * 3 else 0)
