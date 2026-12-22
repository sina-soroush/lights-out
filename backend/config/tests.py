"""The settings as they are online, where DJANGO_DEBUG is off."""

import os
import subprocess
import sys
from pathlib import Path

from config.settings import database

BACKEND = Path(__file__).parents[1]
ONLINE = {
    "DJANGO_DEBUG": "",
    "DJANGO_SECRET_KEY": "a-long-secret-that-is-only-for-this-test-0123456789",
    "VERCEL": "1",
}


def check(**changes) -> subprocess.CompletedProcess:
    command = [sys.executable, "manage.py", "check", "--deploy", "--fail-level", "WARNING"]
    env = os.environ | ONLINE | changes
    return subprocess.run(command, cwd=BACKEND, env=env, capture_output=True, text=True)


def test_django_has_no_warnings_about_the_settings():
    result = check()

    assert result.returncode == 0, result.stderr


def test_a_missing_setting_is_named():
    assert "Set DJANGO_SECRET_KEY" in check(DJANGO_SECRET_KEY="").stderr
    assert "Set DATABASE_URL" in check(DATABASE_URL="", VERCEL="").stderr


def test_reads_the_address_of_the_database():
    settings = database("postgresql://ada:p%40ss%2Fword@db.example.com:6432/league?sslmode=require")

    assert (settings["USER"], settings["PASSWORD"]) == ("ada", "p@ss/word")
    assert (settings["HOST"], settings["PORT"], settings["NAME"]) == (
        "db.example.com",
        6432,
        "league",
    )
    assert settings["OPTIONS"]["sslmode"] == "require"


def test_reads_the_address_of_a_file():
    settings = database("sqlite:///races.sqlite3")

    assert (settings["ENGINE"], settings["NAME"]) == (
        "django.db.backends.sqlite3",
        BACKEND / "races.sqlite3",
    )
