from django.core.management.base import BaseCommand, CommandError

from racing.client import SourceError
from racing.importer import import_season


class Command(BaseCommand):
    help = "Copy a season's calendar, drivers and results from the data source. Safe to run again."

    def add_arguments(self, parser):
        parser.add_argument("year", type=int)

    def handle(self, *args, year, **options):
        try:
            report = import_season(year)
        except SourceError as error:
            raise CommandError(f"{error} Nothing was changed.") from error
        self.stdout.write(str(report))
