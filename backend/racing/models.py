"""Race data, filled in by importer.py. All times are UTC."""

from django.db import models
from django.db.models import Q


class Season(models.Model):
    year = models.PositiveSmallIntegerField(unique=True)
    is_current = models.BooleanField(default=False)

    class Meta:
        ordering = ["-year"]
        constraints = [
            models.UniqueConstraint(
                fields=["is_current"], condition=Q(is_current=True), name="one_current_season"
            ),
        ]

    def __str__(self):
        return str(self.year)


class Driver(models.Model):
    ref = models.CharField(max_length=50, unique=True, help_text="The data source's id.")
    code = models.CharField(max_length=3, blank=True)
    given_name = models.CharField(max_length=50)
    family_name = models.CharField(max_length=50)
    number = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["family_name", "given_name"]

    def __str__(self):
        return f"{self.given_name} {self.family_name}"


class Race(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = "scheduled"
        PROVISIONAL = "provisional"  # Results are in, but a penalty can still change them.
        FINAL = "final"
        CANCELLED = "cancelled"

    season = models.ForeignKey(Season, on_delete=models.PROTECT, related_name="races")
    round = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        help_text="Changes when an earlier race is cancelled. Empty for a cancelled race.",
    )
    name = models.CharField(max_length=100)
    circuit = models.CharField(max_length=100)
    country = models.CharField(max_length=60)
    qualifying_start = models.DateTimeField(null=True, blank=True)
    race_start = models.DateTimeField(null=True, blank=True)
    lock_override = models.DateTimeField(
        null=True, blank=True, help_text="Closes picks at this time instead of at qualifying."
    )
    status = models.CharField(max_length=20, choices=Status, default=Status.SCHEDULED)
    provisional_at = models.DateTimeField(null=True, blank=True)
    results_hash = models.CharField(max_length=64, blank=True, editable=False)

    class Meta:
        ordering = ["season", "round"]
        constraints = [
            models.UniqueConstraint(fields=["season", "name"], name="one_race_per_name"),
            # Checked at the end of the transaction: renumbering a season passes through duplicates.
            models.UniqueConstraint(
                fields=["season", "round"],
                name="one_race_per_round",
                deferrable=models.Deferrable.DEFERRED,
            ),
        ]

    def __str__(self):
        return f"{self.name} {self.season}"

    @property
    def locks_at(self):
        """When picks close, or None while the source has not published a time."""
        return self.lock_override or self.qualifying_start


class RaceEntry(models.Model):
    """A driver taking part in a race, so one that players can pick."""

    race = models.ForeignKey(Race, on_delete=models.CASCADE, related_name="entries")
    driver = models.ForeignKey(Driver, on_delete=models.PROTECT, related_name="entries")
    team_name = models.CharField(max_length=60)

    class Meta:
        verbose_name_plural = "race entries"
        constraints = [
            models.UniqueConstraint(fields=["race", "driver"], name="one_entry_per_driver"),
        ]

    def __str__(self):
        return f"{self.driver} ({self.team_name})"


class RaceResult(models.Model):
    race = models.ForeignKey(Race, on_delete=models.CASCADE, related_name="results")
    driver = models.ForeignKey(Driver, on_delete=models.PROTECT, related_name="results")
    position = models.PositiveSmallIntegerField(
        null=True, blank=True, help_text="Empty when the driver was not classified."
    )
    status_text = models.CharField(max_length=60, blank=True)

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["race", "driver"], name="one_result_per_driver"),
        ]

    def __str__(self):
        return f"{self.position or 'Not classified'}: {self.driver}"
