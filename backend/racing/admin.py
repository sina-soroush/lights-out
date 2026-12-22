from django.contrib import admin

from .models import Driver, Race, RaceEntry, RaceResult, Season


@admin.register(Season)
class SeasonAdmin(admin.ModelAdmin):
    list_display = ["year", "is_current"]


@admin.register(Driver)
class DriverAdmin(admin.ModelAdmin):
    list_display = ["family_name", "given_name", "code", "number"]
    search_fields = ["family_name", "given_name", "code"]


class ResultInline(admin.TabularInline):
    model = RaceResult
    autocomplete_fields = ["driver"]
    extra = 0


class EntryInline(admin.TabularInline):
    model = RaceEntry
    autocomplete_fields = ["driver"]
    extra = 0


@admin.register(Race)
class RaceAdmin(admin.ModelAdmin):
    list_display = ["name", "season", "round", "qualifying_start", "race_start", "status"]
    list_filter = ["season", "status"]
    search_fields = ["name", "circuit", "country"]
    inlines = [ResultInline, EntryInline]
