# Clearhaul

[![CI](https://github.com/Zubair-hussain/Clearhaul/actions/workflows/ci.yml/badge.svg)](https://github.com/Zubair-hussain/Clearhaul/actions/workflows/ci.yml)

Weather-aware truck routing. Enter an origin, a destination, a departure time and
a load weight. Clearhaul compares three routes against the forecast for the hour
the truck reaches each point, and recommends the safest one.

**[Open the live app](https://demo.zubairhussain.xyz)**

![Planning a trip from Seattle to Boise, then playing the 48 hour forecast](docs/media/intro.gif)

The loop runs at 1.5 times speed. [Full video](docs/media/intro.mp4) and
[screenshot](docs/media/desktop.png).

## Table of contents

- [Features](#features)
- [How it decides](#how-it-decides)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Tests and coverage](#tests-and-coverage)
- [Project directory](#project-directory)
- [Deployment](#deployment)
- [Known limits](#known-limits)
- [Documentation](#documentation)

## Features

- Three route options from a truck routing engine that takes the load weight into account
- Weather sampled every 10, 25 or 50 miles at the estimated arrival time
- Risk levels from the assessment's wind, rain, snow and load rules
- A recommendation with the rule that decided it
- A map with all routes, checkpoints, arrival times and risk
- A corridor heatmap with a 0 to 48 hour slider for risk, wind, rain and snow
- A spoken guide with animated cards and arrows that show how everything works

## How it decides

Every checkpoint gets the worst level among wind, rain and snow, after the load
rules are applied. Routes are then compared in this order, and the first
difference decides:

1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk, weighted by distance
5. Shortest drive time

The brief starts at Severe miles. No Travel is worse than Severe, so it is
checked first. If even the best route has No Travel conditions, the app says not
to depart. [Risk and recommendation](docs/risk-and-recommendation.md) covers band
edges and other choices.

## Tech stack

| Part | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, MapLibre GL |
| Backend | Django 5.2, Django REST Framework |
| Routing | Valhalla truck profile, with OSRM for trips beyond its distance limit |
| Weather | Open-Meteo, with the US National Weather Service as backup |
| Place search | Photon |
| Map tiles | OpenFreeMap |

None of these services needs an API key.

## Quick start

You need Python 3.10 or newer and Node.js 24. Commands are for PowerShell.

Start the API:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
$env:DJANGO_DEBUG = "true"
.venv\Scripts\python manage.py runserver
```

In a second terminal, start the web app:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. On macOS and Linux, use `.venv/bin/python` and
`export DJANGO_DEBUG=true`.

## Tests and coverage

332 tests in 44 files. Both suites fail below 90% coverage, here and
[in CI](https://github.com/Zubair-hussain/Clearhaul/actions/workflows/ci.yml). No test touches the network.

| Suite | Tests | Statements | Branches | Settings |
| --- | --- | --- | --- | --- |
| Backend | 190 | 99.8% | 97.8% | [pyproject.toml](backend/pyproject.toml) |
| Frontend | 142 | 99.7% | 94.5% | [vite.config.ts](frontend/vite.config.ts) |

<details>
<summary>Backend: every source file with its tests</summary>

| Source | Tests | Count | Coverage |
| --- | --- | --- | --- |
| [risk.py](backend/routing/services/risk.py) | [test_risk.py](backend/tests/test_risk.py) | 41 | 100% |
| [views.py](backend/routing/views.py), [serializers.py](backend/routing/serializers.py), [exception_handler.py](backend/routing/exception_handler.py) | [test_api.py](backend/tests/test_api.py) | 23 | 100%, 100%, 94% |
| [geo.py](backend/routing/services/geo.py) | [test_geo.py](backend/tests/test_geo.py) | 16 | 100% |
| [weather.py](backend/routing/services/weather.py) | [test_weather.py](backend/tests/test_weather.py) | 15 | 100% |
| [national_weather.py](backend/routing/services/national_weather.py) | [test_national_weather.py](backend/tests/test_national_weather.py) | 14 | 100% |
| [recommendation.py](backend/routing/services/recommendation.py) | [test_recommendation.py](backend/tests/test_recommendation.py) | 14 | 100% |
| [engines.py](backend/routing/services/engines.py) | [test_engines.py](backend/tests/test_engines.py) | 12 | 100% |
| [route_options.py](backend/routing/services/route_options.py) | [test_route_options.py](backend/tests/test_route_options.py) | 12 | 100% |
| [checkpoints.py](backend/routing/services/checkpoints.py) | [test_checkpoints.py](backend/tests/test_checkpoints.py) | 11 | 100% |
| [planner.py](backend/routing/services/planner.py) | [test_planner.py](backend/tests/test_planner.py) | 8 | 100% |
| [places.py](backend/routing/services/places.py) | [test_places.py](backend/tests/test_places.py) | 7 | 100% |
| [forecast.py](backend/routing/services/forecast.py) | [test_forecast.py](backend/tests/test_forecast.py) | 6 | 100% |
| [heatmap.py](backend/routing/services/heatmap.py) | [test_heatmap.py](backend/tests/test_heatmap.py) | 6 | 98% |
| [settings.py](backend/config/settings.py) | [test_config.py](backend/tests/test_config.py) | 3 | 95% |
| [logging.py](backend/config/logging.py), [middleware.py](backend/routing/middleware.py) | [test_logging.py](backend/tests/test_logging.py) | 2 | 100%, 100% |

</details>

<details>
<summary>Frontend: every source file with its tests</summary>

| Source | Tests | Count | Statements | Branches |
| --- | --- | --- | --- | --- |
| [tripMap.ts](frontend/src/lib/tripMap.ts) | [tripMap.test.ts](frontend/src/lib/tripMap.test.ts) | 16 | 100% | 94% |
| [TripForm.tsx](frontend/src/components/TripForm.tsx) | [TripForm.test.tsx](frontend/src/components/TripForm.test.tsx) | 9 | 100% | 100% |
| [TourArt.tsx](frontend/src/tour/TourArt.tsx) | [TourArt.test.tsx](frontend/src/tour/TourArt.test.tsx) | 9 | 100% | 100% |
| [client.ts](frontend/src/api/client.ts) | [client.test.ts](frontend/src/api/client.test.ts) | 8 | 100% | 100% |
| [useTripPlan.ts](frontend/src/hooks/useTripPlan.ts) | [useTripPlan.test.ts](frontend/src/hooks/useTripPlan.test.ts) | 8 | 100% | 92% |
| [PlaceField.tsx](frontend/src/components/PlaceField.tsx) | [PlaceField.test.tsx](frontend/src/components/PlaceField.test.tsx) | 7 | 100% | 100% |
| [format.ts](frontend/src/lib/format.ts) | [format.test.ts](frontend/src/lib/format.test.ts) | 7 | 100% | 78% |
| [geometry.ts](frontend/src/lib/geometry.ts) | [geometry.test.ts](frontend/src/lib/geometry.test.ts) | 7 | 100% | 88% |
| [heatRaster.ts](frontend/src/lib/heatRaster.ts) | [heatRaster.test.ts](frontend/src/lib/heatRaster.test.ts) | 7 | 99% | 75% |
| [tourLayout.ts](frontend/src/lib/tourLayout.ts) | [tourLayout.test.ts](frontend/src/lib/tourLayout.test.ts) | 7 | 100% | 100% |
| [Tour.tsx](frontend/src/tour/Tour.tsx) | [Tour.test.tsx](frontend/src/tour/Tour.test.tsx) | 7 | 100% | 100% |
| [ForecastSlider.tsx](frontend/src/components/ForecastSlider.tsx) | [ForecastSlider.test.tsx](frontend/src/components/ForecastSlider.test.tsx) | 5 | 100% | 100% |
| [App.tsx](frontend/src/App.tsx) | [App.test.tsx](frontend/src/App.test.tsx) | 4 | 100% | 95% |
| [useNarration.ts](frontend/src/hooks/useNarration.ts) | [useNarration.test.ts](frontend/src/hooks/useNarration.test.ts) | 4 | 96% | 88% |
| [usePlaceSearch.ts](frontend/src/hooks/usePlaceSearch.ts) | [usePlaceSearch.test.ts](frontend/src/hooks/usePlaceSearch.test.ts) | 4 | 100% | 100% |
| [useTourLayout.ts](frontend/src/hooks/useTourLayout.ts) | [useTourLayout.test.ts](frontend/src/hooks/useTourLayout.test.ts) | 4 | 100% | 100% |
| [Results.tsx](frontend/src/components/Results.tsx) | [Results.test.tsx](frontend/src/components/Results.test.tsx) | 4 | 100% | 100% |
| [risk.ts](frontend/src/lib/risk.ts) | [risk.test.ts](frontend/src/lib/risk.test.ts) | 4 | 100% | 100% |
| [ForecastBar.tsx](frontend/src/components/ForecastBar.tsx) | [ForecastBar.test.tsx](frontend/src/components/ForecastBar.test.tsx) | 3 | 100% | 100% |
| [MapView.tsx](frontend/src/components/MapView.tsx) | [MapView.test.tsx](frontend/src/components/MapView.test.tsx) | 3 | 97% | 88% |
| [steps.ts](frontend/src/tour/steps.ts) | [steps.test.ts](frontend/src/tour/steps.test.ts) | 3 | 100% | 100% |
| [usePlayback.ts](frontend/src/hooks/usePlayback.ts) | [usePlayback.test.ts](frontend/src/hooks/usePlayback.test.ts) | 2 | 100% | 100% |
| [Legend.tsx](frontend/src/components/Legend.tsx) | [Legend.test.tsx](frontend/src/components/Legend.test.tsx) | 2 | 100% | 100% |
| [RouteCard.tsx](frontend/src/components/RouteCard.tsx) | [RouteCard.test.tsx](frontend/src/components/RouteCard.test.tsx) | 2 | 100% | 100% |
| [whenIdle.ts](frontend/src/lib/whenIdle.ts) | [whenIdle.test.ts](frontend/src/lib/whenIdle.test.ts) | 2 | 100% | 100% |
| [CheckpointList.tsx](frontend/src/components/CheckpointList.tsx) | [CheckpointList.test.tsx](frontend/src/components/CheckpointList.test.tsx) | 1 | 100% | 100% |
| [RiskStrip.tsx](frontend/src/components/RiskStrip.tsx) | [RiskStrip.test.tsx](frontend/src/components/RiskStrip.test.tsx) | 1 | 100% | 100% |
| [Segmented.tsx](frontend/src/components/Segmented.tsx) | [Segmented.test.tsx](frontend/src/components/Segmented.test.tsx) | 1 | 100% | 100% |
| [hourStore.ts](frontend/src/lib/hourStore.ts) | [hourStore.test.ts](frontend/src/lib/hourStore.test.ts) | 1 | 100% | 100% |

</details>

### Running the checks

| Check | Command | Folder |
| --- | --- | --- |
| Backend tests and coverage | `.venv\Scripts\python -m pytest -n auto --cov` | `backend` |
| Pylint | `.venv\Scripts\python -m pylint config routing tests` | `backend` |
| Frontend tests and coverage | `npm run test:coverage` | `frontend` |
| ESLint | `npm run lint` | `frontend` |
| Types and production build | `npm run build` | `frontend` |
| Lighthouse site audit | `npm run audit:site` | `frontend` |

[Testing](docs/testing.md) has more detail.

## Project directory

```text
Clearhaul/
├── .github/
│   └── workflows/
│       ├── ci.yml                       Lint, tests and build on GitHub
│       ├── keep-awake.yml               Scheduled health check of the live API
│       └── site-audit.yml               Lighthouse audit on GitHub
├── backend/
│   ├── config/
│   │   ├── __init__.py                  Marks the config package
│   │   ├── logging.py                   Rotating log files and console output
│   │   ├── settings.py                  Django settings
│   │   ├── urls.py                      Root URLs
│   │   └── wsgi.py                      Entry point for gunicorn
│   ├── logs/
│   │   ├── .gitignore                   Keeps log files out of git
│   │   └── README.md                    What each log file holds
│   ├── routing/
│   │   ├── services/
│   │   │   ├── __init__.py              Marks the services package
│   │   │   ├── checkpoints.py           Checkpoints with arrival times
│   │   │   ├── engines.py               Valhalla and OSRM clients
│   │   │   ├── errors.py                Errors shown to users
│   │   │   ├── forecast.py              The hourly forecast for one place
│   │   │   ├── geo.py                   Distances, polylines and simplification
│   │   │   ├── heatmap.py               Corridor grid for 48 hours
│   │   │   ├── http.py                  Shared HTTP client
│   │   │   ├── national_weather.py      Backup forecasts from the US National Weather Service
│   │   │   ├── places.py                Place search and time zones
│   │   │   ├── planner.py               Assembling a complete plan
│   │   │   ├── recommendation.py        Ranking and its explanation
│   │   │   ├── risk.py                  Weather bands and load rules
│   │   │   ├── route_options.py         Choosing three distinct routes
│   │   │   └── weather.py               Hourly forecasts, batched and cached
│   │   ├── __init__.py                  Marks the routing package
│   │   ├── exception_handler.py         One shape for all errors
│   │   ├── middleware.py                Request logging
│   │   ├── serializers.py               Request validation
│   │   ├── urls.py                      API URLs
│   │   └── views.py                     API endpoints
│   ├── tests/
│   │   ├── __init__.py                  Marks the tests package
│   │   ├── conftest.py                  Shared test fixtures
│   │   ├── factories.py                 Builders for test data
│   │   ├── settings.py                  Settings for the test run
│   │   ├── test_api.py                  Tests for the endpoints
│   │   ├── test_checkpoints.py          Tests for checkpoints
│   │   ├── test_config.py               Tests for settings
│   │   ├── test_engines.py              Tests for routing clients
│   │   ├── test_forecast.py             Tests for reading a forecast
│   │   ├── test_geo.py                  Tests for geometry
│   │   ├── test_heatmap.py              Tests for the corridor grid
│   │   ├── test_logging.py              Tests for logging
│   │   ├── test_national_weather.py     Tests for the backup forecasts
│   │   ├── test_places.py               Tests for place search
│   │   ├── test_planner.py              Tests for the assembled plan
│   │   ├── test_recommendation.py       Tests for ranking
│   │   ├── test_risk.py                 Tests for bands and load rules
│   │   ├── test_route_options.py        Tests for route selection
│   │   └── test_weather.py              Tests for forecast loading
│   ├── .env.example                     Environment variables the API reads
│   ├── manage.py                        Django command line
│   ├── pyproject.toml                   Settings for pytest, coverage and Pylint
│   ├── requirements-dev.txt             Packages for tests and linting
│   └── requirements.txt                 Packages for running the API
├── docs/
│   ├── media/
│   │   ├── desktop.png                  Screenshot
│   │   ├── intro.gif                    Looping intro
│   │   └── intro.mp4                    Intro video
│   ├── api.md                           API reference
│   ├── architecture.md                  How the parts work together
│   ├── deployment.md                    Hosting steps
│   ├── guide.md                         How the guided tour works
│   ├── risk-and-recommendation.md       Rules and ranking in detail
│   └── testing.md                       Running the checks
├── frontend/
│   ├── public/
│   │   ├── icon.svg                     Site icon
│   │   ├── share.png                    Image for shared links
│   │   └── site.webmanifest             Web app manifest
│   ├── scripts/
│   │   ├── record_voice.py              Records the guided tour
│   │   └── site-audit.mjs               Lighthouse audit
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.test.ts           Tests for the API client
│   │   │   ├── client.ts                API client
│   │   │   └── types.ts                 API types
│   │   ├── assets/
│   │   │   └── tour/
│   │   │       ├── checkpoints.mp3      Recording for the checkpoints card
│   │   │       ├── done.mp3             Recording for the done card
│   │   │       ├── forecast.mp3         Recording for the forecast card
│   │   │       ├── interval.mp3         Recording for the interval card
│   │   │       ├── map.mp3              Recording for the map card
│   │   │       ├── routes.mp3           Recording for the routes card
│   │   │       ├── trip.mp3             Recording for the trip card
│   │   │       └── welcome.mp3          Recording for the welcome card
│   │   ├── components/
│   │   │   ├── CheckpointList.test.tsx  Tests for the checkpoint list
│   │   │   ├── CheckpointList.tsx       Checkpoint list
│   │   │   ├── ForecastBar.test.tsx     Tests for the forecast panel
│   │   │   ├── ForecastBar.tsx          Forecast panel
│   │   │   ├── ForecastSlider.test.tsx  Tests for the slider
│   │   │   ├── ForecastSlider.tsx       Forecast slider and play button
│   │   │   ├── Legend.test.tsx          Tests for the color scale
│   │   │   ├── Legend.tsx               Color scale
│   │   │   ├── MapView.test.tsx         Tests for the map component
│   │   │   ├── MapView.tsx              Connects React to the map
│   │   │   ├── PlaceField.test.tsx      Tests for the place field
│   │   │   ├── PlaceField.tsx           Origin and destination field
│   │   │   ├── Results.test.tsx         Tests for the results
│   │   │   ├── Results.tsx              Recommendation and routes
│   │   │   ├── RiskStrip.test.tsx       Tests for the risk bar
│   │   │   ├── RiskStrip.tsx            Risk along a route as a bar
│   │   │   ├── RouteCard.test.tsx       Tests for the route summary
│   │   │   ├── RouteCard.tsx            Route summary
│   │   │   ├── Segmented.test.tsx       Tests for the segmented control
│   │   │   ├── Segmented.tsx            Segmented control
│   │   │   ├── TripForm.test.tsx        Tests for the trip form
│   │   │   └── TripForm.tsx             Trip form
│   │   ├── hooks/
│   │   │   ├── useNarration.test.ts     Tests for the recordings
│   │   │   ├── useNarration.ts          Playing the tour recordings
│   │   │   ├── usePlaceSearch.test.ts   Tests for place suggestions
│   │   │   ├── usePlaceSearch.ts        Place suggestions
│   │   │   ├── usePlayback.test.ts      Tests for playback
│   │   │   ├── usePlayback.ts           Forecast playback
│   │   │   ├── useTourLayout.test.ts    Tests for following the target
│   │   │   ├── useTourLayout.ts         Following what the tour points at
│   │   │   ├── useTripPlan.test.ts      Tests for plan loading
│   │   │   └── useTripPlan.ts           Loading the plan and heatmap
│   │   ├── lib/
│   │   │   ├── format.test.ts           Tests for formatting
│   │   │   ├── format.ts                Times, durations and distances
│   │   │   ├── geometry.test.ts         Tests for geometry
│   │   │   ├── geometry.ts              Truck position, bounds and labels
│   │   │   ├── heatRaster.test.ts       Tests for heatmap drawing
│   │   │   ├── heatRaster.ts            Heatmap drawing
│   │   │   ├── hourStore.test.ts        Tests for the slider position
│   │   │   ├── hourStore.ts             Slider position outside React
│   │   │   ├── risk.test.ts             Tests for risk helpers
│   │   │   ├── risk.ts                  Risk colors, labels and stretches
│   │   │   ├── tourLayout.test.ts       Tests for tour placement
│   │   │   ├── tourLayout.ts            Placing the tour card and arrow
│   │   │   ├── tripMap.test.ts          Tests for the map
│   │   │   ├── tripMap.ts               Everything drawn on the map
│   │   │   ├── whenIdle.test.ts         Tests for idle waiting
│   │   │   └── whenIdle.ts              Waiting for an idle browser
│   │   ├── test/
│   │   │   ├── fakeAudio.ts             Stand-in for the audio player
│   │   │   ├── fakeMapLibre.ts          Stand-in for MapLibre
│   │   │   ├── fixtures.ts              Test data
│   │   │   └── setup.ts                 Test environment setup
│   │   ├── tour/
│   │   │   ├── Tour.test.tsx            Tests for the tour
│   │   │   ├── Tour.tsx                 Guided tour
│   │   │   ├── TourArt.test.tsx         Tests for the pictures
│   │   │   ├── TourArt.tsx              Moving pictures on the cards
│   │   │   ├── steps.json               Words and targets of the tour
│   │   │   ├── steps.test.ts            Tests for the tour steps
│   │   │   └── steps.ts                 Tour steps with their recordings
│   │   ├── App.test.tsx                 Tests for the whole page
│   │   ├── App.tsx                      Page layout and state
│   │   ├── css.d.ts                     Types for custom CSS properties
│   │   ├── main.tsx                     Browser entry point
│   │   ├── styles.css                   Styles
│   │   └── vite-env.d.ts                Types for build variables
│   ├── .env.example                     Environment variables for the build
│   ├── eslint.config.js                 ESLint rules
│   ├── index.html                       Page shell with SEO tags
│   ├── package-lock.json                Exact package versions
│   ├── package.json                     Packages and scripts
│   ├── tsconfig.app.json                TypeScript settings for the app
│   ├── tsconfig.json                    TypeScript projects
│   ├── tsconfig.node.json               TypeScript settings for tooling
│   ├── vercel.json                      Vercel hosting
│   └── vite.config.ts                   Build, test and SEO file settings
├── .gitattributes                       Line ending rules
├── .gitignore                           Files git leaves out
├── README.md                            Project overview
└── render.yaml                          Render hosting
```

## Deployment

The app is live at [demo.zubairhussain.xyz](https://demo.zubairhussain.xyz). The
frontend runs on Vercel and passes API requests to the backend on Render, at
[clearhaul-25u0.onrender.com](https://clearhaul-25u0.onrender.com/api/health), and a
[scheduled health check](.github/workflows/keep-awake.yml) keeps it awake.
[Deployment](docs/deployment.md) has the steps.

## Known limits

- Times are drive time. Breaks and hours-of-service rules are not included.
- Trips longer than about 930 miles in a straight line use general road data,
  because the public truck routing server refuses them. The app says when this happens.
- Departures can be up to 10 days ahead, so the whole trip stays inside the forecast.
- The free forecast service limits requests. Several long trips in one minute can
  hit the limit, and the app then asks the user to wait.

## Documentation

- [Architecture](docs/architecture.md)
- [Risk and recommendation](docs/risk-and-recommendation.md)
- [API reference](docs/api.md)
- [Guided tour](docs/guide.md)
- [Testing](docs/testing.md)
- [Deployment](docs/deployment.md)
