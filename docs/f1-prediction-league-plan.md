# Prediction league: the plan

> **Status: PHASES A AND B DONE (2026-12-22). The demo is online at <https://lights-out-pi-nine.vercel.app>.** Decisions 1, 2, 13 and 15 in §1 are the owner's and are binding. The ones marked *Built* were proposals and are in the code now. The ones marked *Proposed* are defaults chosen while planning and are cheap to change before their phase starts.
>
> Working name: **Lights Out**. Check that the name and domain are free before launch.

**Where it stands today.** The race data is in place: tables (`backend/racing/models.py`) and the import of a whole season (`backend/racing/importer.py`). On top of it there is a demo that works without an account: the scoring (`backend/game/scoring.py`), its API (`backend/demo/`) and a website with a 3D world (`frontend/`). There are no players, picks or leagues yet. The four personal projects on the portfolio run in the browser only, and the projects with a Django backend are private, so this one exists to show a complete backend in public code. Race data was checked on 2026-12-22 (§3): the 2026 season is complete, and the 2027 calendar is not published there yet.

**What it does.**

1. Before each Grand Prix, a player picks who will finish 1st, 2nd and 3rd.
2. Picks lock when qualifying starts, and only then can players see each other's.
3. After the race, results arrive on their own and every pick is scored.
4. Friends compete in private leagues joined by an invite link.
5. Anyone can try a real 2026 race without an account.

**Out of scope for v1.**

- Money, prizes or betting of any kind
- Sprint races, pole position and fastest-lap picks
- Live timing during a race
- The strategy simulator (a possible v2)
- Native phone apps, chat and public league search

---

## 1. Decisions

| # | Topic | Decision | Why |
| --- | --- | --- | --- |
| 1 | Product | Prediction league, not the strategy simulator | Owner's choice, 2026-12-22 |
| 2 | First step | This plan before any code | Owner's choice, 2026-12-22 |
| 3 | What you predict | *Built.* The podium, in order | Takes seconds to fill in and is easy to explain |
| 4 | Lock time | *Proposed.* Start of qualifying | Copying the qualifying top three was the best simple strategy in three of the last four seasons (§2.3), so a later lock would reward waiting |
| 5 | Scoring | *Built.* 5 for the exact place, 2 for a podium driver in the wrong place, 5 bonus for a perfect podium. Maximum 20 | Tested on 2023–2026 (§2.3) |
| 6 | One pick per race | *Proposed.* A pick counts in all of a player's leagues | No repeated typing, and no hedging between leagues |
| 7 | Ties | *Proposed.* Most exact places, then most perfect podiums, then a shared rank | Can be calculated from the scores alone |
| 8 | Sign-in | *Proposed.* One-time link by email, no passwords | Nothing to leak or reset; the email is also needed for reminders |
| 9 | Demo | *Built.* A no-account demo on real 2026 races that saves nothing | Works all year, including when there is no racing, and lets a recruiter try it in a minute |
| 10 | Backend | *Built.* Django REST Framework and PostgreSQL | The stack the portfolio claims but cannot show publicly |
| 11 | Frontend | *Built.* React, TypeScript, Vite, Tailwind CSS | Three of the four current projects are plain JavaScript |
| 12 | Background work | *Proposed.* Django commands started by GitHub's scheduler, no Celery or Redis | Two small jobs do not justify a queue. On Vercel's free plan a job runs only [once a day](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing), too rarely for results |
| 13 | Hosting | Vercel for the website and the API, in Frankfurt and on the free plan. Website and API share one address (`vercel.json`). No database server online: the demo's races are in an SQLite file that every build writes | Owner's choice, 2026-12-22. No server to look after, and every push puts a new version online. Nothing is saved for players, so a database server would only hold races that never change |
| 14 | Money | *Proposed.* Free, with no ads | The race data is licensed for non-commercial use only (§3) |
| 15 | 3D and motion | The website is 3D, made with three.js, with the best motion possible at 60 frames a second | Owner's choice, 2026-12-22 |
| 16 | How the 3D is drawn | *Built.* The `WebGLRenderer` of three.js and one frame loop outside React. No React Three Fiber and no animation library | In a [comparison](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904) the newer WebGPU renderer needed about twice the processor time per frame. [React Three Fiber's own advice](https://r3f.docs.pmnd.rs/advanced/pitfalls) is to keep fast updates out of React |
| 17 | Music | *Built.* It plays while the cars drive, and a button switches it off. The clip is by Hans Zimmer, and the website names him | Owner's choice, 2026-12-22. The owner takes care of the licence, which has to cover the public website and the public code |

## 2. Data model

All times are stored in UTC and shown in the visitor's own time zone.

### 2.1 Tables

**`User`**: `email` (unique, case-insensitive), `display_name` (2–30 characters), `reminders_on` (default off), `created_at`. Built in phase A without `display_name` and `reminders_on`, which come in phase C.

**`LoginToken`**: `user`, `token_hash`, `expires_at` (15 minutes), `used_at`. Only the hash is stored.

**`Season`**: `year` (unique), `is_current` (only one may be true).

**`Driver`**: `ref` (unique, the data source's id), `code`, `given_name`, `family_name`, `number`.

**`Race`**

| Field | Type | Notes |
| --- | --- | --- |
| `season`, `name` | FK, text | Unique together. How a race is matched with the data source |
| `round` | int, null | Unique in a season, but it can change (§3). Empty for a cancelled race. Never use it to identify a race |
| `circuit`, `country` | text | |
| `qualifying_start`, `race_start` | datetime, null | Empty until the source publishes a time |
| `lock_override` | datetime, null | Set by an admin, or by `sync_calendar` when a locked race is postponed. Wins over `qualifying_start` |
| `status` | enum | `scheduled`, `provisional`, `final`, `cancelled` |
| `results_hash` | text | Shows whether a later check brought different results |
| `provisional_at` | datetime, null | Starts the 7-day correction window |

**`RaceEntry`**: `race`, `driver`, `team_name`. Unique on race and driver. These are the drivers a player can pick.

**`RaceResult`**: `race`, `driver`, `position` (null if not classified), `status_text`. Unique on race and driver.

**`Prediction`**: `user`, `race`, `p1`, `p2`, `p3`, `updated_at`. Unique on user and race. A database check requires three different drivers.

**`Score`**: `prediction` (one to one), `points`, `exact_hits`, `podium_hits`, `is_perfect`, `computed_at`.

**`League`**: `name` (3–40 characters), `season`, `owner`, `invite_code` (unique, random), `created_at`.

**`Membership`**: `league`, `user`, `joined_at`. Unique on league and user. At most 50 members per league.

Standings are calculated from `Score` when requested, not stored. A 50-person league over a 23-race season is about 1,150 rows.

### 2.2 Race states

"Open" and "locked" are **not** stored. A race is locked when the server time reaches `lock_override`, or `qualifying_start` if there is no override. Every save checks this inside its transaction, so a late cron job can never leave picks open.

| State | Event | Next state | Side effects |
| --- | --- | --- | --- |
| `scheduled` | Calendar changes the time | `scheduled` | Lock time moves with it, unless the race has already locked (§6) |
| `scheduled` | Results arrive | `provisional` | Save results, score all picks, set `provisional_at` |
| `scheduled` | Results first arrive more than 7 days after the race | `final` | Same, but there is nothing left to wait for |
| `scheduled` | Race is no longer on the calendar | `cancelled` | It loses its round number. Picks stay visible but are never scored |
| `cancelled` | Race reinstated | `scheduled` | Existing picks count again |
| `provisional` | Results change (a penalty, for example) | `provisional` | Replace results, score all picks again |
| `provisional` | 7 days pass | `final` | Automatic checks stop |
| `final` | An import finds different results | `final` | Replace results, score all picks again |
| `final` | Admin asks for a new check | `provisional` | Same as "Results change" |

### 2.3 Scoring, tested on 2023–2026

Example: the podium is **A, B, C** and the pick is **A, C, D**. A is exact (5), C is on the podium in the wrong place (2), D is not on it (0). Total: **7**.

Four simple strategies, scored on every race from round 2 onwards (89 races):

| Strategy | 2023 | 2024 | 2025 | 2026 | Average per race | Share of the maximum |
| --- | --- | --- | --- | --- | --- | --- |
| Qualifying top three | 141 | 150 | 223 | 133 | 7.3 | 36% |
| Championship top three | 147 | 131 | 131 | 104 | 5.8 | 29% |
| Same podium as the last race | 126 | 77 | 120 | 103 | 4.8 | 24% |
| Random picks from the top six | 68 | 89 | 92 | 83 | 3.7 | 19% |

How each one is worked out: "championship" is the order before that race, counting Grand Prix points only. Equal points are split by wins, then by second places, and so on. "Random" is the average of every possible ordered pick from the championship top six.

- **Lock before qualifying.** Players who could wait for it would gain about 1.5 points a race over following the championship. In 2025 the gap was 4.
- **There is room for skill.** With picks locked before qualifying, the best simple strategy earns about 29% of the maximum.
- **Perfect podiums are rare.** These strategies managed 7 in total: 6 from qualifying and 1 from the championship.

## 3. Race data

Source: [Jolpica F1 API](https://github.com/jolpica/jolpica-f1), checked on 2026-12-22.

| What was checked | Result | What the plan does |
| --- | --- | --- |
| 2026 season | 23 races, all with a qualifying time, results and 22 cars | Used for the demo and the tests |
| 2027 season | No races or drivers yet | The import runs daily; an admin can load a calendar file if it is late |
| Cancelled races | Deleted by the source, and every later race is renumbered. In 2026 Bahrain and Saudi Arabia were cancelled, so Miami went from round 6 to round 4 | Match races by name. A race that disappears is marked as cancelled |
| Retired drivers | They have a `position` too. Only `positionText` shows who was classified | Save a position only when `positionText` is a number |
| Limits | 4 requests a second, 500 an hour, and they will be reduced | Save everything in our database; visitors never trigger a request |
| App name | Required by their rules. A test script without one got a 403 error | Send `LightsOut/<version>` as the `User-Agent` |
| Licence | CC BY-NC-SA 4.0, non-commercial | No ads or charges; credit the source and link the licence in the footer |
| Reliability | Run by volunteers, no guarantee | Retry later, show "results pending", let an admin enter results |
| Line-ups | Changed before 4 races in 2026 and 10 in 2024 | Copy entries from the previous race, then let an admin edit them |

**Names and logos.** Formula 1 names and marks are trademarks. Do not use "F1" in the product name, use no official logos, team badges or driver photos, and put an "unofficial, not associated with Formula 1" line in the footer.

## 4. Backend surface

All paths start with `/api/v1`. "Player" means signed in.

| Method | Path | Permission | Request | Response |
| --- | --- | --- | --- | --- |
| POST | `/auth/link` | Anyone, throttled | `email` | 202 always, so it never reveals who has an account |
| POST | `/auth/verify` | Anyone, throttled | `token` | 200 and a session cookie; 400 if expired or used |
| POST | `/auth/logout` | Player | none | 204 |
| GET, PATCH, DELETE | `/me` | Player | `display_name`, `reminders_on` | Profile; DELETE removes the account |
| GET | `/races` | Anyone | `?season=` | Calendar with lock time, status and your pick |
| GET | `/races/{id}` | Anyone | none | Race, drivers to pick, results if in |
| PUT | `/races/{id}/prediction` | Player | `p1`, `p2`, `p3` | 200; 409 if locked; 400 if invalid |
| DELETE | `/races/{id}/prediction` | Player | none | 204; 409 if locked |
| GET, POST | `/leagues` | Player | `name` | Your leagues; 201 when created |
| GET | `/leagues/{id}` | Member | none | League and members; 404 for non-members |
| PATCH, DELETE | `/leagues/{id}` | Owner | `name` | League; 204 |
| POST | `/leagues/{id}/invite` | Owner | none | New invite code; the old one stops working |
| GET | `/invites/{code}` | Anyone, throttled | none | League name and member count only |
| POST | `/invites/{code}/join` | Player | none | League; 409 if full |
| DELETE | `/leagues/{id}/members/{userId}` | Owner, or yourself | none | 204 |
| GET | `/leagues/{id}/standings` | Member | none | Rank, name, points, exact places, perfect podiums |
| GET | `/leagues/{id}/races/{raceId}/picks` | Member | none | Before the lock: who has picked. After it: every pick and its points |
| GET | `/demo/races` | Anyone | none | Every 2026 race with a final result, but not the result itself |
| GET | `/demo/races/{id}` | Anyone | none | The race and the drivers to pick, in championship order before that race |
| POST | `/demo/races/{id}/play` | Anyone, 60 a minute | `p1`, `p2`, `p3` | Your points for each place, the full result, and what two simple strategies would have scored. Nothing is saved. 400 if invalid; 404 if the race can't be played |

The three demo endpoints are built. The others belong to phases C and D.

**Django apps:** `accounts`, `racing` (calendar, drivers, results), `game` (predictions, scoring, leagues), `demo`.

- `game/scoring.py` is one pure function: three picks and a podium in, points out. The live game and the demo both use it.
- `racing/client.py` is the only file that talks to the data source.

**Scheduled commands**

| Command | Runs | Does |
| --- | --- | --- |
| `import_season <year>` | By hand, and in every build for Vercel. Built in phase A | Copies a whole season. The two sync commands will reuse its code |
| `sync_calendar` | Daily | Updates races and times, creates missing entries |
| `sync_results` | Every 15 minutes | Calls the source only if a race started over 90 minutes ago and has no results. Rechecks provisional races once a day |
| `send_reminders` | Hourly | Emails players who asked for it and have no pick, 24 hours before the lock |

Each command takes a database lock, so two copies cannot run together, and can safely be run again.

GitHub can start a job [a little late, and stops scheduled jobs after 60 days without activity in the repository](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows). Phase E has to deal with both.

**Online**

- Only `/api/` is public. The admin pages stay on the developer's computer until phase E needs them.
- The database is a file inside the API's package (`backend/vercel-build.sh`), and it can only be read. Anything that saves, so phases C to F, needs a database server first.
- SQLite and PostgreSQL sort empty values differently, so say where they go. The demo's tests run on both.
- The CDN keeps the race list and the races for a day, because finished races don't change. An endpoint with changing or personal data must not copy that.

## 5. Frontend surface

| Page | Path | Main content |
| --- | --- | --- |
| Home. *Built* | `/` | What it is and how it works, "Play the demo". "Sign in" comes with phase C |
| Demo. *Built* | `/demo/:raceId?` | Pick a podium for a 2026 race, watch the lap, see your points and compare them with two simple strategies. Without an id: the last race |
| Next race | `/race` | Countdown to the lock, three places to fill, save |
| Season | `/season` | Every race with your pick and points |
| Race | `/season/:raceId` | Result, your score explained line by line |
| Leagues | `/leagues` | Your leagues, create one |
| League | `/leagues/:id` | Standings, picks by race, invite link |
| Join | `/join/:code` | League name, then sign in and join |
| Account | `/account` | Name, reminders, delete account |

- **The look:** `design-style.md` has the colours, type, layout and motion.
- **Picking works by tapping or with the keyboard:** a tap on a driver fills the open place, a tap on a place opens it again. Dragging isn't built. If it comes later, it is never the only way.
- **3D is never required.** Without WebGL, and with less motion, every page still does its job.
- **States every page needs:** loading, empty, error with retry, locked, results pending, phone width, dark mode.
- **After a race:** points appear one line at a time. Skip the animation when reduced motion is on.
- **Language:** English first. Keep all text in one file so other languages can be added.

## 6. Edge cases

| Case | Input / state | Expected |
| --- | --- | --- |
| Save at the last second | Request arrives after the lock | 409, and the page switches to locked. Server time decides |
| Wrong clock on the phone | Device is 10 minutes slow | Countdown uses the server's time |
| Same driver twice | `p1` equals `p2` | 400, and refused by the database too |
| Driver not entered | Driver id from another race | 400 |
| Picked driver withdraws | Before the lock | Player can change the pick; the page shows a warning |
| Picked driver withdraws | After the lock | The pick stays and that place scores 0 |
| Qualifying moved earlier | New time has already passed | Race locks at once; saved picks stand |
| Qualifying moved later | Race was already locked | It stays locked, because players can already see each other's picks. `sync_calendar` saves the original time in `lock_override` |
| Qualifying moved later | Race not locked yet | The lock moves to the new time |
| Race cancelled mid-season | The source renumbers the later races | Every pick stays with its own race |
| Penalty after the race | Podium changes the next day | Everything is scored again and the page says "Results updated" |
| Results incomplete | Fewer than three classified drivers | Do not score; try again later |
| Source is down on race day | Errors or no answer | "Results pending". Commands retry; an admin can enter results |
| Joining mid-season | 10 races already run | Earlier picks count; races without a pick score 0. The join page says so |
| No pick made | Race is over | 0 points, shown as "No pick" |
| Owner deletes their account | League has other members | Ownership passes to the longest-standing member; an empty league is deleted |
| Player deletes their account | Has picks and scores | All of their data is removed and standings close the gap |
| Email scanner opens the sign-in link | Link visited before the player does | Opening the link does nothing. The page has a "Sign in" button that uses it |
| Invite code guessed | Many requests from one address | Throttled; codes are random and long |

## 7. Proposed and open

- *Proposed:* the decisions marked that way in §1.
- *Open:* the name and domain.
- *Open:* which service sends the emails, and its cost. Needed by phase C.
- *Open:* Vercel can run the website and the API in one project since [Services](https://vercel.com/docs/services), which is still in beta. If it causes trouble, use two projects and let the website pass `/api/` on.
- *Open:* sprint races. 2026 had 6, so they could be worth adding later.
- *Later:* the strategy simulator as a second feature, using the same races and drivers.

## 8. Roadmap

Each phase ends with something that works. Phase B is the first version to put online.

| Phase | Delivers | Acceptance | Tests | Status |
| --- | --- | --- | --- | --- |
| **A. Base and race data** | Public repo, Docker Compose, GitHub Actions, race tables, data client, 2026 imported | One command starts everything. The import gives 23 races, each with 22 results. Running it twice changes nothing | Client against saved responses, including 403, 429 and timeout; repeated import | ☑ 2026-12-22 |
| **B. Demo online** | Scoring function, demo API, home and demo pages, first deployment | A stranger on a phone can pick, reveal and see their score without an account. Nothing is saved | Every scoring case; the strategies in §2.3 give the same totals for 2026 (all but qualifying, which isn't stored) | ☑ 2026-12-22, played online on a computer and on a real phone |
| **C. Accounts and picks** | Email sign-in, next race, season, account page | A pick can be changed until the lock and not one second after | Lock boundary, link reuse and expiry, two saves at once, account deletion | ☐ |
| **D. Leagues** | Create, invite, join, standings, picks by race | Two accounts can share a league. Neither sees the other's pick before the lock | Permissions for every endpoint, ties, ownership transfer, league limit | ☐ |
| **E. Automatic results** | Scheduled commands, corrections, admin tools | Replaying a 2026 race goes from locked to scored with no manual step. A changed result updates the standings | Every row in §2.2, source failure, commands overlapping | ☐ |
| **F. Launch** | Reminders, accessibility pass, backups, README, portfolio card | A keyboard-only player can do everything. A backup has been restored once. The portfolio links to the demo and the code | End-to-end run: sign in, pick, lock, score, standings | ☐ |

**Deadline.** Phases A–E need to be live before qualifying at the first 2027 race. The date isn't in the data source yet, so check it when the calendar is published. If time runs short, launch with A–D and enter results by hand.

**Portfolio card (phase F).** The text goes in `index.html`, `resume.html` and the four translation files of the portfolio.

## 9. Verification

- **Automated, on every push:** backend tests with pytest on PostgreSQL, the demo's tests on SQLite too, a check for missing migrations, TypeScript check, frontend tests and build, a full start, and from phase F one end-to-end run. Separate jobs that run at the same time.
- **By hand, before launch:**
  1. Open the site on a phone, signed out, and play a demo race.
  2. Sign in with two accounts and join the same league.
  3. Save a pick on each. Check that neither can see the other's.
  4. Set `lock_override` to now. Check that saving fails and both picks appear.
  5. Import a result, then a corrected one. Check that the standings change both times.
  6. Delete one account. Check that the league still works.
