# Development image: Python and the tools. docker-compose.yml shares the code with it.
# Online there is no image: Vercel builds the API itself, see vercel.json.
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
# Caches stay in the container: on GitHub it may not write into the project folder.
ENV RUFF_CACHE_DIR=/tmp/ruff PYTEST_ADDOPTS="-o cache_dir=/tmp/pytest"

WORKDIR /app
COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir --disable-pip-version-check --root-user-action=ignore -r requirements-dev.txt

RUN useradd --create-home app
USER app

CMD ["sh", "-c", "python manage.py migrate --noinput && exec python manage.py runserver 0.0.0.0:8000"]
