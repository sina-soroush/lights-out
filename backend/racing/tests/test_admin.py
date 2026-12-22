import pytest
from django.urls import reverse

from racing.importer import import_season
from racing.models import Race


@pytest.mark.django_db
def test_the_season_can_be_browsed_in_the_admin(admin_client, source):
    import_season(2026, source.client())
    race = Race.objects.get(name="Monaco Grand Prix")

    race_list = admin_client.get(reverse("admin:racing_race_changelist"))
    race_page = admin_client.get(reverse("admin:racing_race_change", args=[race.pk]))
    drivers = admin_client.get(reverse("admin:racing_driver_changelist"), {"q": "leclerc"})

    assert "Monaco Grand Prix" in race_list.text
    assert "Charles Leclerc" in race_page.text
    assert "Leclerc" in drivers.text
