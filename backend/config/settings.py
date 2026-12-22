"""Django settings. Anything that differs between machines comes from environment variables."""

import os
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

from django.core.exceptions import ImproperlyConfigured

# Working name. The race data source refuses requests that don't name the app and its version.
APP_NAME = "LightsOut"
APP_VERSION = "0.1.0"

BACKEND = Path(__file__).parents[1]
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ON_VERCEL = bool(os.environ.get("VERCEL"))


def required(name: str, development: str) -> str:
    """An environment variable that has a default value in development only."""
    value = os.environ.get(name) or (development if DEBUG else "")
    if not value:
        raise ImproperlyConfigured(f"Set {name}, or DJANGO_DEBUG=1 for development.")
    return value


SECRET_KEY = required("DJANGO_SECRET_KEY", development="development-only")

# Vercel only passes on requests for the project's own addresses, so Django needn't check them.
ALLOWED_HOSTS = ["*"] if ON_VERCEL else ["localhost", "127.0.0.1"]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "accounts",
    "racing",
    "game",
    "demo",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
STATIC_URL = "static/"


def database(address: str) -> dict:
    """Reads postgresql://user:password@host:5432/name?sslmode=require, or sqlite:///file."""
    url = urlsplit(address)
    if url.scheme == "sqlite":
        file = BACKEND / url.path.removeprefix("/")
        return {"ENGINE": "django.db.backends.sqlite3", "NAME": file}
    return {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": url.hostname,
        "PORT": url.port or "",
        "NAME": url.path.removeprefix("/"),
        "USER": unquote(url.username or ""),
        "PASSWORD": unquote(url.password or ""),
        # Without a limit, a visitor would wait for minutes when the database doesn't answer.
        "OPTIONS": {"connect_timeout": 10, **dict(parse_qsl(url.query))},
    }


# Online, only the demo runs, and it saves nothing. Its races come from a file that every build
# writes (vercel-build.sh), so no database server is needed there.
DATABASES = {
    "default": database(
        "sqlite:///races.sqlite3"
        if ON_VERCEL
        else required("DATABASE_URL", development="postgresql://league:league@localhost/league")
    )
}

# Our own user model from the first migration, because Django can't easily swap it later.
AUTH_USER_MODEL = "accounts.User"

# Only admins have a password. Players will sign in with an emailed link.
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": f"django.contrib.auth.password_validation.{name}"}
    for name in (
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    )
]

REST_FRAMEWORK = {
    # Only our own website uses the API, so there are no browsable pages.
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    # Closed, unless a view opens itself up.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    # Limits apply to views with a throttle_scope, for each visitor.
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.ScopedRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"demo-play": "60/min"},
}

# Stored in UTC. The browser shows each visitor their own time.
USE_TZ = True
TIME_ZONE = "UTC"

if not DEBUG:
    # Vercel turns HTTP into HTTPS, sends the HSTS header, and passes requests on over HTTP.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    # The third one: SQLite can't postpone a check, which only matters when a season changes.
    SILENCED_SYSTEM_CHECKS = ["security.W004", "security.W008", "models.W038"]
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    # Without this, Django would only report errors by email. Vercel keeps what is printed.
    LOGGING = {
        "version": 1,
        "disable_existing_loggers": False,
        "handlers": {"console": {"class": "logging.StreamHandler"}},
        "root": {"handlers": ["console"], "level": "WARNING"},
    }
