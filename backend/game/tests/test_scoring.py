import pytest

from game.scoring import score

A, B, C, D, E, F = range(1, 7)


@pytest.mark.parametrize(
    ("picks", "places", "bonus", "total"),
    [
        pytest.param((A, B, C), (5, 5, 5), 5, 20, id="perfect podium"),
        pytest.param((A, B, D), (5, 5, 0), 0, 10, id="two exact"),
        pytest.param((A, C, B), (5, 2, 2), 0, 9, id="right drivers, two swapped"),
        pytest.param((A, C, D), (5, 2, 0), 0, 7, id="example in the plan"),
        pytest.param((B, C, A), (2, 2, 2), 0, 6, id="right drivers, all in the wrong place"),
        pytest.param((D, E, C), (0, 0, 5), 0, 5, id="only third place"),
        pytest.param((D, A, E), (0, 2, 0), 0, 2, id="one on the podium, wrong place"),
        pytest.param((D, E, F), (0, 0, 0), 0, 0, id="nobody on the podium"),
    ],
)
def test_scoring_when_the_podium_is_a_b_c(picks, places, bonus, total):
    result = score(picks, podium=(A, B, C))

    assert (result.places, result.bonus, result.total) == (places, bonus, total)
