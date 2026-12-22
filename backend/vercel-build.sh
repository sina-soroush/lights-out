# Vercel runs this before a new version goes online. If it fails, the old version stays.
set -eu

# A preview uses the same database as the website, so it must not change it.
[ "$VERCEL_ENV" = production ] || exit 0

: "${DATABASE_URL:?No database yet. Create one under Storage, connect it, then deploy again.}"

# Changing the tables needs a direct connection, not the shared ones that the API uses.
export DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"

python manage.py migrate --noinput
python manage.py import_season 2026 --if-missing
