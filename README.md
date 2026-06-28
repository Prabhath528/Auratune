# MusiCrate

A weather-based music streaming web app. Listeners get track suggestions
based on the live weather at their location; any listener can become a
creator, upload tracks tagged by weather + searchable tags, and build a
channel. Installable as a PWA in Chrome.

- **Frontend:** plain HTML / CSS / JS (no framework, no build step)
- **Backend:** FastAPI + SQLAlchemy
- **Database:** MySQL (via XAMPP)
- **Weather:** [Open-Meteo](https://open-meteo.com) — free, no API key needed
- **Theme:** dark + purple (per your request — not the green in the reference UI)

---

## 1. Project structure

```
musicrate-app/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI entry point (serves API + the frontend)
│   │   ├── config.py        # reads .env
│   │   ├── database.py      # SQLAlchemy engine/session
│   │   ├── models.py        # ORM models (mirrors schema.sql)
│   │   ├── schemas.py       # Pydantic request/response models
│   │   ├── security.py      # password hashing + JWT
│   │   ├── deps.py          # auth dependencies (get_current_user, require_creator)
│   │   ├── weather_utils.py # Open-Meteo call + weather-code -> mood mapping
│   │   ├── utils.py         # file upload helpers
│   │   └── routers/         # auth, users, tracks, creator, playlists, search, weather
│   ├── uploads/
│   │   ├── images/          # public (thumbnails, profile/cover pics)
│   │   └── audio/            # PRIVATE — only served through an authenticated endpoint
│   ├── schema.sql           # import this into MySQL/phpMyAdmin
│   ├── seed_data.py         # optional: adds a demo creator + 7 demo tracks
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── index.html           # the app itself (home/browse/search/playlists/profile — all one page)
    ├── login.html / signup.html
    ├── creator-studio.html  # upload + manage tracks
    ├── manifest.json + service-worker.js   # PWA
    ├── css/  (styles.css, auth.css, studio.css)
    └── js/   (config.js, api.js, common.js, player.js, weather.js, app.js, auth.js, creator-studio.js, pwa.js)
```

---

## 2. Setup

### 2.1 Database (XAMPP)

1. Open the XAMPP control panel and start **MySQL** (Apache isn't needed —
   the Python backend serves everything itself).
2. Open phpMyAdmin → **Import** → choose `backend/schema.sql` → Go.
   This creates the `musicrate` database and all tables.
   (Or from a terminal: `mysql -u root -p < backend/schema.sql`)

### 2.2 Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows
# source venv/bin/activate       # macOS/Linux

pip install -r requirements.txt
copy .env.example .env           # Windows: copy / macOS/Linux: cp
```

Open `.env` and check `DATABASE_URL` matches your XAMPP MySQL credentials
(default XAMPP is `root` with **no password** on port `3306`, which is
already the default in `.env.example`).

```bash
uvicorn app.main:app --reload
```

The first run auto-creates any missing tables. Then, optionally, seed some
demo content (downloads a few small royalty-free demo tracks, needs internet):

```bash
python seed_data.py
```

That gives you a demo channel ("Demo Wave") with 7 tracks spread across every
weather type, login `demo@musicrate.app` / `demopass123`, so the Home page
isn't empty on first run.

### 2.3 Open the app

Go to **http://localhost:8000** in **Chrome** (the install button below
relies on Chrome's install API). Don't open `index.html` directly from disk —
it has to be loaded through the FastAPI server so the API calls and the
service worker work.

Interactive API docs are at **http://localhost:8000/docs** if you want to
poke at the backend directly.

---

## 3. How the requested features were implemented

| Your request | Where it lives |
|---|---|
| Home view like Spotify, browsable before signup | `index.html` "Home"/"Browse" views — public, no login needed |
| No account → can't play songs | `GET /api/tracks/*` (browse/search) are public; `GET /api/tracks/{id}/stream` requires a JWT. The player fetches audio as an authenticated blob, so a logged-out click opens a "create account" modal instead of playing |
| Weather-based suggestions, real weather, location permission | `weather.js` asks `navigator.geolocation`, backend calls Open-Meteo (`weather_utils.py`) and maps the WMO weather code → `sunny / cloudy / rainy / snowy / stormy / clear_night / any`, then `GET /api/tracks/suggested` returns tracks tagged for that mood |
| Everyone is a listener; can become a creator | `POST /api/users/me/become-creator` — flips `is_creator`, creates a `creator_channels` row. Entry point: Profile page |
| Creator Studio: upload with title/description/weather type/tags, thumbnail | `creator-studio.html` + `POST /api/creator/tracks` (multipart: audio + optional thumbnail + form fields) |
| Search by tags | `GET /api/search?q=...` matches title, description, and tags |
| Playlists (YouTube-Studio-like) | `playlists.py` — create, add/remove tracks, set a cover image |
| Profile pic / cover pic upload | `POST /api/users/me/profile-pic` and `/cover-pic` |
| Install via Chrome, mobile install prompt | `manifest.json` + `service-worker.js` + `pwa.js` using Chrome's `beforeinstallprompt` — an "Install app" card appears in the sidebar once Chrome considers the app installable |
| Internet images | New "any-weather" placeholders and demo thumbnails use placehold.co; you can also set a custom thumbnail per track in Creator Studio |
| Purple theme | `css/styles.css` — CSS variables, easy to retint from one place if you want to tweak the exact shade |

---

## 4. Scope decisions worth knowing about

A project like this can grow indefinitely, so a few things were simplified
on purpose rather than half-built:

- **No real OAuth.** The Google/Facebook buttons on the signup/login pages
  are there visually (matching your reference) but show a toast saying
  social login isn't wired up — real OAuth needs registered app
  credentials from each provider, which is a separate setup step on your end.
- **No separate Albums / Artists / Radio / Podcast entities.** Your
  reference UI's sidebar had these, but they'd need their own data models
  that weren't part of the spec. "Browse" + tag/weather search cover
  discovery instead.
- **No server-side audio duration detection.** Reading actual mp3/wav
  duration server-side needs an extra library (e.g. `mutagen`); track
  durations show as `--:--` until that's added.
- **Multi-page, not a single bundled SPA framework.** Everything is plain
  JS/HTML on purpose (as requested) — `index.html` itself behaves like an
  SPA internally (the player keeps playing while you browse/search/view
  playlists), but Creator Studio and auth are separate page loads, which is
  why playback pauses if you go into Creator Studio.
- **`Base.metadata.create_all()` runs on startup** as a convenience so
  missing tables get created automatically — `schema.sql` is still the
  source of truth and what you should use for a clean install.

## 5. If something doesn't connect

- **"Could not auto-create tables" on startup / API calls fail:** MySQL
  isn't running in XAMPP, or `.env`'s `DATABASE_URL` doesn't match your
  XAMPP credentials/port.
- **Geolocation prompt never appears / suggestions stay generic:** the
  browser blocked location for `localhost` — check the site settings (lock
  icon in the address bar) and allow location, then refresh.
- **Install button does nothing:** Chrome only offers `beforeinstallprompt`
  after its own heuristics are satisfied (a few visits, valid manifest,
  service worker registered) — it can take a visit or two before the
  button lights up.
