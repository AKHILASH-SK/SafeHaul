# SafeHaul

**Weather-aware route planning for heavy trucks.** A driver enters where they start, where they are going, when they leave and how much they are hauling. SafeHaul finds three genuinely different routes, reads the forecast for the **hour the truck will actually be at each stretch of road**, rates every stretch from *Low* to *No Travel*, recommends the safest route and shows everything on a map with a 0–48 hour weather heatmap.

Built as a full-stack take-home for Spotter AI: **React + TypeScript** frontend, **Django REST** backend.

| | |
|---|---|
| Repository | https://github.com/AKHILASH-SK/SafeHaul |
| Live app | https://safehaul-blue.vercel.app (sign in with Google; the API runs on Render's free tier, so the first request after a quiet spell can take up to a minute) |
| Live API | https://safehaul-api-m6lz.onrender.com/api/health/ |
| Walkthrough video | `<add the Loom URL>` |

![The planner in the dark theme: three routes, the recommendation, the risk-coloured route on the map and the 48-hour heatmap slider](docs/screenshots/planner-dark.png)

---

## What it does

**The brief**

- Origin, destination, departure time and load weight in; **three routes** out.
- Weather is sampled along every route at a **checkpoint spacing the user chooses** (10, 25 or 50 miles, or any custom distance from 5 to 100 miles) at the truck's **ETA** for that point, not "right now".
- Every checkpoint gets a risk level from wind, rain and snow plus the load rules (below).
- A **recommended route** is picked by: least dangerous road, then lowest average risk, then shortest time.
- The map shows the routes, the checkpoints (colour *and* shape per level), ETAs and risk, and a **0–48 hour heatmap slider** with play/pause.

**Beyond the brief**

- **Works worldwide**, not just in the US: place search is worldwide and the forecast comes from Open-Meteo with an automatic fallback to MET Norway.
- **Route inspector** for the selected route: Overview (risk breakdown, trouble spots with when and why), Weather (strongest wind/rain/snow and a chart of each along the road), Compare (all three routes side by side) and Stops (every checkpoint with its reason).
- **Map layers:** dark/light, streets, satellite (zoom to house level), 3D terrain and buildings, live rain radar, a globe view, fullscreen.
- **Drive the route:** a truck marker travels the route and the heatmap follows the hour it reaches each place.
- **Light and dark themes**, miles/km switch, mobile layout.
- **Sign-in** (Google or email via Firebase), a stored profile and **saved trips** in MongoDB.

<details>
<summary>More screenshots</summary>

![The route inspector's Weather tab](docs/screenshots/route-inspector.png)

![The planner in the light theme](docs/screenshots/planner-light.png)

</details>

---

## How the risk is decided

Each checkpoint is rated on three things separately. The checkpoint takes the **worst** of the three.

| Level | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|
| Low | < 25 | < 0.10 | < 0.5 |
| Moderate | 25 – 34 | 0.10 – 0.25 | 0.5 – 1.0 |
| High | 35 – 44 | 0.25 – 0.50 | 1.0 – 2.0 |
| Severe | 45 – 54 | 0.50 – 1.00 | 2.0 – 3.0 |
| No Travel | ≥ 55 | > 1.00 | > 3.0 |

**Load rules** (they only ever raise wind risk):

- Wind of **55 mph or more** is No Travel for any load.
- Wind of **45–54 mph** with a load over **30,000 lb** is No Travel.
- Wind of **35–44 mph** with a load over **40,000 lb** is Severe.

**Boundary convention.** The brief's table has ranges that touch (rain `0.10–0.25` then `0.25–0.50`). I resolved it one way and apply it everywhere: wind is a table of lower bounds (≥ 25 is Moderate, ≥ 35 High …); for rain and snow the shared edge belongs to the **lower** level, so Low is strictly below the first limit and No Travel strictly above the last. This is documented in [`backend/trips/risk.py`](backend/trips/risk.py) and covered by boundary tests.

**Choosing the best route** ([`recommend.py`](backend/trips/recommend.py)). Each checkpoint stands for the road halfway to its neighbours, so Severe/High *miles* add up to the true route length. Routes are compared in this order, and later items only break ties:

1. Fewest **No Travel** miles (a route you cannot drive never beats one you can; if every route is blocked, nothing is recommended)
2. Fewest **Severe** miles
3. Fewest **High** miles
4. Lowest mile-weighted **average risk**
5. Shortest **drive time**

---

## How it works

```
 Browser (React, Vite)                       Django REST API                          External services
 ─────────────────────                       ───────────────                          ─────────────────
 place search ───────────────────────────────────────────────────────────────────────► Mapbox Geocoding
 trip form ── POST /api/analyze/ ─► routing.py ── 3 distinct routes ────────────────► Mapbox Directions
                                    checkpoints.py ── points + ETAs every N miles
                                    weather.py ── hourly forecast per point ─────────► Open-Meteo
                                                   (fallback: MET Norway)
                                    risk.py ── level per checkpoint (wind/rain/snow + load)
                                    recommend.py ── rank routes, pick one
 ◄─ routes, checkpoints, risk, ETAs ─
 heatmap ─── POST /api/heatmap/ ─► heatmap.py ── grid around the routes × 49 hours
 map (mapbox-gl) draws routes, checkpoints, heatmap, radar, drive-the-route
```

- **Routing.** Mapbox Directions returns at most two alternatives, so to reach three the backend also asks for routes that pass through a point pushed to the side of the fastest road, then keeps only candidates that are really different (under 85 % shared road) and not absurdly slower or longer.
- **Checkpoints and ETAs.** Points are placed by fraction along the drawn line (the drawn line can be slightly shorter than the reported distance). The truck is assumed to travel at the route's average speed, which gives each point an ETA.
- **Weather.** One request carries up to 50 locations; batches run in parallel and results are cached per ~5 km cell for 30 minutes, so a whole trip needs only a few calls and repeat trips cost nothing. The value used is the forecast hour nearest to the ETA.
- **Heatmap.** Points along and 15 miles either side of each route are thinned to a grid (at most 450 cells), fetched once, and rated for each of the next 48 hours **with the same risk rules as the checkpoints**, so the heatmap and the route colours can never disagree.
- **The risk rules live only in the backend.** The frontend never re-implements them; it displays what the API returns.

---

## Tech stack

| | |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, react-router, mapbox-gl 3, Firebase Auth |
| Backend | Python, Django 6 + Django REST framework, gunicorn, PyJWT (verifies Firebase tokens), pymongo |
| Data | Mapbox (routing, geocoding, base maps), Open-Meteo + MET Norway (forecast), MongoDB Atlas (profiles, saved trips) |
| Tests | Django test runner (166 tests), Vitest + Testing Library (142 tests) |
| Lint / types | oxlint, `tsc -b` |

---

## Run it locally

You need Python 3.12+, Node 20.19+ (or 22.12+), and a free [Mapbox](https://www.mapbox.com) public token (`pk.…`). The weather services need no key.

```bash
git clone https://github.com/AKHILASH-SK/SafeHaul.git
cd SafeHaul
cp .env.example backend/.env          # then edit: MAPBOX_TOKEN at least
cp .env.example frontend/.env         # then edit: VITE_MAPBOX_TOKEN at least
```

**Backend** (http://localhost:8000):

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate                # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py runserver 8000
```

**Frontend** (http://localhost:5190):

```bash
cd frontend
npm install
npm run dev
```

With no Firebase values set, the app runs **without sign-in** so you can try it straight away. To try the full sign-in flow, fill in the Firebase and MongoDB values and set `REQUIRE_SIGN_IN=true` (see below).

> A restart is needed after editing `backend/.env`: Django reads it once at start-up.

### Configuration

Backend (`backend/.env`):

| Variable | Purpose |
|---|---|
| `MAPBOX_TOKEN` | Routing (Directions API), called from the server. Required. |
| `DJANGO_SECRET_KEY` | Required in production; a placeholder is used locally. |
| `DJANGO_DEBUG` | `1` for development. |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hosts. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins (default `http://localhost:5190`). |
| `WEATHER_SOURCE` | Leave unset for Open-Meteo. `metno` = MET Norway (worldwide), `nws` = US National Weather Service (US only), `synthetic` = made-up storms for demos (never in production). |
| `WEATHER_FALLBACK` | On by default: if Open-Meteo is overloaded or over quota, retry once with MET Norway. `off` disables it. |
| `FIREBASE_PROJECT_ID` | Used to verify the sign-in token on each request. |
| `MONGODB_URI`, `MONGODB_DB` | Profiles and saved trips (without them `/api/me/` and `/api/trips/` answer 503). |
| `REQUIRE_SIGN_IN` | `true` in production: `/api/analyze/` and `/api/heatmap/` then need a signed-in, email-verified user. |

Frontend (`frontend/.env`): `VITE_API_URL`, `VITE_MAPBOX_TOKEN` (the map and place search run in the browser), and the four `VITE_FIREBASE_*` values from the Firebase console (Project settings → Your apps → Web app). All are public by design; the Mapbox token should be restricted to your site's URL in the Mapbox dashboard.

`.env` files are git-ignored. Never commit them.

### Tests

```bash
cd backend  && .venv/Scripts/python manage.py test trips      # 166 tests
cd frontend && npm test && npm run lint && npx tsc -b         # 142 tests, lint, types
```

The backend tests never touch the network: Mapbox, the weather services, Firebase and MongoDB are all faked. They cover the risk boundaries and load rules, the ranking and its tie-breaks, checkpoint placement and ETAs, the heatmap, both weather sources and the fallback, spacing limits, auth, and the API contract.

---

## API

| Method and path | What it does |
|---|---|
| `GET /api/health/` | Liveness check. |
| `POST /api/analyze/` | `{origin, destination, depart_at, load_lb, interval_mi}` → three routes with checkpoints, risk, ETAs, summaries and the recommendation. |
| `POST /api/heatmap/` | `{routes, depart_at, load_lb}` → the 49-frame corridor risk grid for the slider. |
| `GET/POST /api/me/` | The signed-in user's profile. |
| `GET/POST /api/trips/`, `DELETE /api/trips/<id>/` | Saved trips (up to 50 per person). |

Places are `{lat, lon, label}`. `load_lb` is 0–120,000. `interval_mi` is 5–100 (a spacing that would mean more than 400 stops on one route is rejected with a clear message). `depart_at` may be up to 7 days ahead. Validation errors come back as `400` with a readable message; upstream problems (routing or weather down) as `502`; the API never leaks tokens or raw upstream errors.

---

## Assumptions and limits

I would rather state these than have them found:

- **Car routing, not truck routing.** Mapbox's driving profile does not know about truck height, weight or hazmat restrictions. The weather logic is truck-aware; the road network is not.
- **No traffic, rest breaks or hours-of-service.** ETAs assume the route's average speed all the way.
- **Forecast resolution.** Open-Meteo and MET Norway forecasts are on a grid of roughly 10 km, and the risk uses sustained wind rather than gusts. Local effects (a mountain pass, a bridge) are smoothed out. MET Norway has no direct snowfall field, so snow is estimated from precipitation when the air temperature is at or below about 0.5 °C.
- **Forecast range.** Departures are limited to 7 days ahead; the heatmap covers 48 hours from departure.
- **Free tiers.** Open-Meteo's free tier has a daily quota, which is why results are cached and a worldwide fallback exists. Heavy production use would need a paid plan or a commercial weather provider.
- **Three routes is a target, not a promise.** Between nearby places only two meaningfully different roads may exist; the app then says so instead of inventing a third.

## Data sources and credits

Routing, geocoding and base maps © [Mapbox](https://www.mapbox.com) and © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors · Forecasts from [Open-Meteo](https://open-meteo.com) and the [MET Norway](https://api.met.no) Locationforecast API · Satellite imagery © Esri, Maxar, Earthstar Geographics · Live radar from [RainViewer](https://www.rainviewer.com) · 3D terrain from the AWS Terrain Tiles (Terrarium) dataset.

---

## Deploying

The backend is a standard Django app (WSGI) and the frontend a static Vite build, so both run on free tiers.

**Backend on Render** (Web Service, root directory `backend`)

- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn config.wsgi --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120` (a trip check can take 10–40 s, longer than gunicorn's 30 s default)
- Or use the included [`render.yaml`](render.yaml): *New → Blueprint*, pick the repo, and fill in the three secrets it asks for
- Environment: `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` (the frontend's exact URL), `MAPBOX_TOKEN`, `FIREBASE_PROJECT_ID`, `MONGODB_URI`, `MONGODB_DB`, `REQUIRE_SIGN_IN=true`. Do **not** set `WEATHER_SOURCE`.
- Render's free tier sleeps when idle, so the first request after a quiet period can take 30–60 seconds; the app shows a "still working" message while it wakes.

**Frontend on Vercel** (root directory `frontend`)

- Build command `npm run build`, output directory `dist`; `vercel.json` already rewrites every path to `index.html` so deep links such as `/plan` work.
- Environment: `VITE_API_URL` (the Render URL), `VITE_MAPBOX_TOKEN`, `VITE_FIREBASE_*`.
- Add the Vercel domain to Firebase → Authentication → Settings → **Authorized domains**, or Google sign-in will be refused. Restrict the Mapbox token to that domain.

---

## Project layout

```
backend/
  config/            settings (everything comes from environment variables), URLs, test runner
  trips/
    risk.py          the thresholds, load rules and per-checkpoint classification
    recommend.py     route summaries and the ranking
    checkpoints.py   checkpoint placement and ETAs
    routing.py       three distinct routes from Mapbox
    weather*.py      Open-Meteo, MET Norway, NWS and synthetic sources, caching, fallback
    heatmap.py       the 48-hour corridor grid
    service.py       ties the steps together for /api/analyze/
    views.py         the API, validation and error mapping
    firebase_auth.py, store.py   sign-in token checks, MongoDB profiles and saved trips
    tests/           unit and API tests (no network)
frontend/src/
  pages/             Home, Planner, Methodology, SignIn, Trips, Welcome
  components/        map, route cards, inspector tabs, heatmap and drive panels, forms
  lib/               API client, geocoding, map styles, drive playback, analysis helpers
  auth/, units/, theme/   sign-in gate, miles/km, light/dark
docs/screenshots/    images used in this README
```
