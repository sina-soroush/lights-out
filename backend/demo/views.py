"""Play a finished race without an account. Nothing is saved."""

from django.db.models import F, QuerySet
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_control
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from game.scoring import score
from racing.form import form_before
from racing.models import Race

from .serializers import EntrySerializer, PicksSerializer, RaceSerializer

SEASON = 2026

# A finished race doesn't change, so the CDN may answer in our place. That also hides the slow
# first request after a quiet time. Every deployment starts with an empty CDN.
from_the_cdn = method_decorator(
    cache_control(public=True, max_age=0, s_maxage=86400, stale_while_revalidate=2592000),
    name="get",
)


def demo_races() -> QuerySet[Race]:
    return Race.objects.filter(season__year=SEASON, status=Race.Status.FINAL)


class DemoView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]


@from_the_cdn
class RaceList(DemoView):
    def get(self, request: Request) -> Response:
        return Response(RaceSerializer(demo_races(), many=True).data)


@from_the_cdn
class RaceDetail(DemoView):
    """One race with the drivers to pick, championship leader first. Never gives the result."""

    def get(self, request: Request, race_id: int) -> Response:
        race = get_object_or_404(demo_races(), pk=race_id)
        form = form_before(race)
        place = {driver: index for index, driver in enumerate(form.order)}
        entries = sorted(
            race.entries.select_related("driver"),
            key=lambda entry: (place.get(entry.driver_id, len(place)), entry.driver.family_name),
        )
        drivers = EntrySerializer(entries, many=True, context={"form": form}).data
        return Response({**RaceSerializer(race).data, "drivers": drivers})


class Play(DemoView):
    throttle_scope = "demo-play"

    def post(self, request: Request, race_id: int) -> Response:
        race = get_object_or_404(demo_races(), pk=race_id)
        # Databases disagree on where empty positions go: SQLite would put them first.
        results = list(race.results.order_by(F("position").asc(nulls_last=True), "id"))
        entered = {result.driver_id for result in results}

        form = PicksSerializer(data=request.data, context={"entered": entered})
        form.is_valid(raise_exception=True)
        picks = [form.validated_data[place] for place in ("p1", "p2", "p3")]

        podium = [result.driver_id for result in results[:3]]
        points = score(picks, podium)
        return Response(
            {
                "total": points.total,
                "places": points.places,
                "bonus": points.bonus,
                "results": [
                    {
                        "driver": result.driver_id,
                        "position": result.position,
                        "status": result.status_text,
                    }
                    for result in results
                ],
                "rivals": _rivals(race, entered, podium),
            }
        )


def _rivals(race: Race, entered: set[int], podium: list[int]) -> list[dict]:
    """Simple strategies to compare a score with. The first race of a season has none."""
    form = form_before(race)
    strategies = {
        "championship": [driver for driver in form.order if driver in entered][:3],
        "last_podium": form.last_podium,
    }
    return [
        {"strategy": name, "picks": picks, "total": score(picks, podium).total}
        for name, picks in strategies.items()
        if len(picks) == 3
    ]
