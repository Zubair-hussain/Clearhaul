# Architecture

## Planning a trip

```mermaid
sequenceDiagram
    participant Browser
    participant API as Django API
    participant Routes as Valhalla or OSRM
    participant Weather as Open-Meteo or NWS
    Browser->>API: POST /api/plans
    API->>Routes: Best route and alternates
    API->>Routes: Detours, if fewer than three
    API->>Weather: Forecasts for all checkpoints
    API-->>Browser: Three scored routes
    Browser->>API: POST /api/heatmaps
    API->>Weather: Forecasts for the corridor grid
    API-->>Browser: 49 hourly frames
```

The plan and the heatmap are separate requests, so routes appear without waiting
for the larger download.

## Step by step

1. **Departure.** The time in the form is read on the clock at the origin, then
   stored as UTC. A dispatcher in another time zone gets the same result.
   Code: `planner.localize`.
2. **Routes.** `route_options.py` asks Valhalla with the gross truck weight: the
   load plus 33,000 lb for an empty tractor and trailer. If Valhalla cannot take
   the trip, the whole plan moves to OSRM. Engines are never mixed, because their
   drive times are not comparable.
3. **Detours.** Engines often return only one or two routes. The app then routes
   through points beside the main route, snapped to a primary road or larger. A
   detour is kept if it shares at most 80% of its road with the others and takes at
   most 35% longer than the fastest. These limits relax only if fewer than three
   routes pass. Any out-and-back near the detour point is trimmed.
4. **Checkpoints.** `checkpoints.py` places one at the start, at every interval and
   at the destination. Arrival times follow the engine's own timing for each
   stretch, not an average speed.
5. **Weather.** `weather.py` loads all checkpoints of all routes together. Nearby
   points share a forecast, and results are cached for 30 minutes.
   If Open-Meteo fails or reports its limit, `national_weather.py` asks the US
   National Weather Service.
6. **Risk and ranking.** See [Risk and recommendation](risk-and-recommendation.md).
7. **Heatmap.** `heatmap.py` builds the finest grid around the routes that needs at
   most 180 forecasts, and returns every hour at once.

## Keeping the slider smooth

- All 49 frames are in the browser before the slider is enabled, so moving it never
  waits for the network.
- `HeatRaster` works out the neighbours and weights of every pixel once. Each frame
  then takes about 2 to 3 ms.
- The slider position lives outside React state. Only the time label and the slider
  re-render, and the map draws at most once per screen refresh.

On a laptop with Intel HD Graphics 630, dragging measured 16.7 ms per frame
(median) and 17.1 ms at worst in Chrome, which is 60 frames per second.

## When something fails

| Failure | What the user sees |
| --- | --- |
| Valhalla refuses or is down | OSRM routes, with a notice about truck limits |
| No road between the places | A message, and the form stays filled in |
| Forecast has a gap | An error. Missing data is never treated as Low risk |
| Open-Meteo is down or at its limit | A National Weather Service forecast, with a notice |
| Both forecast services fail | A request to try again shortly |
| Heatmap fails | Routes stay, with a button to reload the forecast |
| Map tiles fail | Routes and heatmap on a plain background |

## Logs

The API writes to `backend/logs/` and to the console. `app.log` has every request
with its status and duration. `error.log` has errors only. Search text,
coordinates and request bodies are never logged. On Render the files are lost when
the service restarts, so use the console log there.
