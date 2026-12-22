from rest_framework import serializers

from racing.models import Race, RaceEntry


class RaceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Race
        fields = ["id", "round", "name", "country", "circuit", "race_start"]


class EntrySerializer(serializers.ModelSerializer):
    """A driver to pick. Points are the ones scored before this race."""

    id = serializers.IntegerField(source="driver.id")
    code = serializers.CharField(source="driver.code")
    given_name = serializers.CharField(source="driver.given_name")
    family_name = serializers.CharField(source="driver.family_name")
    number = serializers.IntegerField(source="driver.number")
    team = serializers.CharField(source="team_name")
    points = serializers.SerializerMethodField()

    class Meta:
        model = RaceEntry
        fields = ["id", "code", "given_name", "family_name", "number", "team", "points"]

    def get_points(self, entry: RaceEntry) -> int:
        return self.context["form"].points.get(entry.driver_id, 0)


class PicksSerializer(serializers.Serializer):
    p1 = serializers.IntegerField()
    p2 = serializers.IntegerField()
    p3 = serializers.IntegerField()

    def validate(self, picks):
        if len(set(picks.values())) < 3:
            raise serializers.ValidationError("Pick three different drivers.")
        if not set(picks.values()) <= self.context["entered"]:
            raise serializers.ValidationError("Pick drivers who took part in this race.")
        return picks
