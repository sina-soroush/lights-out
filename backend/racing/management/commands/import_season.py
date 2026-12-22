from django.core.management.base import BaseCommand, CommandError

from racing.client import SourceError
from racing.importer import import_season
from racing.models import Season


class Command(BaseCommand):
    help = "Copy a season's calendar, drivers and results from the data source. Safe to run again."

    def add_arguments(self, parser):
        parser.add_argument("year", type=int)
        parser.add_argument(
            "--if-missing", action="store_true", help="Do nothing if we already have this season."
        )

    def handle(self, *args, year, if_missing, **options):
        if if_missing and Season.objects.filter(year=year).exists():
            self.stdout.write(f"{year}: already here. Nothing was changed.")
            return
        try:
            report = import_season(year)
        except SourceError as error:
            raise CommandError(f"{error} Nothing was changed.") from error
        self.stdout.write(str(report))
