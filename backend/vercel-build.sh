# Vercel runs this for every version, previews included. If it fails, the old version stays.
set -eu

# The demo's races never change. They go online as a file next to the API, written from scratch
# each time, so there is no database server to set up or to look after.
rm -f races.sqlite3
python manage.py migrate --noinput
python manage.py import_season 2026
