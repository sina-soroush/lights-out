# Lights Out

Pick the podium before every Grand Prix and compete with your friends in a private league.

![The home page: a toy racing circuit in 3D, with the cars on the grid and all five start lights on](docs/home.jpg)

**[Play the demo](https://lights-out-pi-nine.vercel.app)**: every race of the 2026 season, without an account.

**In progress.** The league with friends comes next. [The plan](docs/f1-prediction-league-plan.md) shows what is done and what is left.

## Run it on your computer

You need [Docker](https://www.docker.com/products/docker-desktop/).

1. Start everything. The first time takes a few minutes.

   ```bash
   docker compose up --build --wait
   ```

2. Load the 2026 season: 23 races with their drivers and results. You can run this again at any time.

   ```bash
   docker compose exec api python manage.py import_season 2026
   ```

3. Open <http://localhost:5173> and play.

To browse the race data as well, create an admin account and sign in at <http://localhost:8000/admin/>.

```bash
docker compose exec api python manage.py createsuperuser
```

`docker compose down` stops everything and keeps your data. If a port is taken, put `WEB_PORT=5174` or `API_PORT=8001` in a file called `.env` and start again.

## Work on it

Edits to the code show up right away. After changing `requirements.txt` or `package.json`, start it again with `docker compose up --build --wait -V`.

| To | Website | API |
| --- | --- | --- |
| Run the tests | `docker compose exec web npm test` | `docker compose exec api pytest` |
| Check the code | `docker compose exec web npm run check` | `docker compose exec api ruff check .` |
| Format the code | `docker compose exec web npm run format` | `docker compose exec api ruff format .` |
| Create a migration | | `docker compose exec api python manage.py makemigrations` |

The tests use saved race data and never contact the real source. GitHub runs all of them, the checks and a full start for every pull request and every push to `main`.

## Put it online

The website and the API run on [Vercel](https://vercel.com), on its free plan. Every push to `main` puts a new version online.

To set up your own copy, import the repository at [vercel.com/new](https://vercel.com/new) and add the environment variable `DJANGO_SECRET_KEY` with a long random value, for example from `python -c "import secrets; print(secrets.token_urlsafe(50))"`. Then deploy.

There is no database to set up. The demo saves nothing, and its races are over, so each build writes them into a small SQLite file that goes online with the API (`backend/vercel-build.sh`). `vercel.json` describes the two parts. The admin pages stay on your own computer.

## How it's built

Django REST Framework and PostgreSQL for the API, React and TypeScript for the pages, three.js for the 3D world. On your computer, everything runs in Docker.

| Folder | What's in it |
| --- | --- |
| `backend/racing/` | Seasons, races, drivers and results, and the import that fills them |
| `backend/game/` | The scoring rules |
| `backend/demo/` | The API behind the demo |
| `backend/accounts/` | User accounts |
| `backend/config/` | Django settings |
| `frontend/src/world/` | The 3D world: circuit, cars, camera and the race |
| `frontend/src/sound/` | The music of the race |
| `frontend/src/pages/` | The pages |
| `docs/` | The plan and the [design style](docs/design-style.md) |

### Smooth at 60 frames a second

- **One loop moves everything.** It works with plain numbers, and React never takes part in a frame. When nothing moves, it stops.
- **The race is planned ahead.** While the lights are on, a second thread works out the whole lap for all 22 cars, including who passes whom. After that it only has to be played.
- **Few, large drawings.** Cars, spectators and trees are instanced: about 187,000 triangles in 16 draw calls.
- **Nothing is new during the race.** Everything is drawn once before you see it, because the first time is always slow.
- **Only as sharp as the device allows.** The picture loses a little detail before it loses speed.

On a laptop with Intel UHD graphics, the race could run at about 130 frames a second in Full HD. To see the frame rate on your device, open <http://localhost:5173/?stats>.

If your device asks for less motion, the race goes straight to its result. Without WebGL the demo still works, only without the 3D world.

## Race data

Race data comes from the [Jolpica F1 API](https://github.com/jolpica/jolpica-f1) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), which doesn't allow commercial use. That includes the saved copies in `backend/racing/tests/saved_responses/`.

## Music

The music of the race, `frontend/src/sound/race.mp3`, is by Hans Zimmer. The rights stay with their owners, so don't reuse it without a licence of your own. If you take the file away, the website is silent.

## Unofficial

This is an unofficial project. It is not associated with Formula 1 or the FIA.

Made by [Sina Soroush](https://github.com/sina-soroush).
