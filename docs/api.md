# API reference

All endpoints are under `/api` and use JSON. Times in responses are UTC, with an
IANA time zone name beside them where local time matters.

## GET /api/health

Returns `{"status": "ok", "version": "72f5268"}`. Render uses it as the health check.
The version is the deployed commit, or `local` on your own computer.

## GET /api/places?q=text

Up to six places in the United States, Canada and Mexico. Text shorter than two
characters returns an empty list.

```json
{
  "places": [
    {
      "name": "Seattle",
      "detail": "Washington, United States",
      "lat": 47.60383,
      "lon": -122.33006,
      "timezone": "America/Los_Angeles"
    }
  ]
}
```

## POST /api/plans

```json
{
  "origin": { "lat": 47.60383, "lon": -122.33006 },
  "destination": { "lat": 43.61656, "lon": -116.20083 },
  "departure": "2026-12-27T08:00",
  "load_lb": 42000,
  "interval_miles": 25
}
```

| Field | Rule |
| --- | --- |
| `departure` | Clock time at the origin, up to 10 days ahead |
| `load_lb` | 1 to 80,000 |
| `interval_miles` | 10, 25 or 50. The default is 25 |

The response has `departure`, `notices`, `recommendation` and `routes`. Each route has:

| Field | Meaning |
| --- | --- |
| `id`, `name` | Letter by rank, and the main highways |
| `distance_miles`, `duration_minutes`, `arrival` | Trip totals |
| `worst_level`, `average_risk`, `miles_by_level` | Risk totals |
| `line` | Coordinates, minutes since departure, and risk segments as index ranges |
| `checkpoints` | Position, arrival time, weather, level and causes |

## POST /api/heatmaps

```json
{
  "points": [{ "lat": 47.6, "lon": -122.3 }, { "lat": 43.6, "lon": -116.2 }],
  "departure": "2026-12-27T16:00:00Z",
  "load_lb": 42000
}
```

Takes 2 to 1,500 points along the routes. The response describes a regular grid
(`north`, `west`, `step`, `rows`, `columns`) and has 49 frames for each of the
`risk`, `wind`, `rain` and `snow` layers. Cells run row by row from the north-west.
A cell outside the corridor is `null`.

## Errors

Every error has the same shape:

```json
{ "message": "Check the highlighted fields.", "fields": { "load_lb": "..." } }
```

| Status | Meaning |
| --- | --- |
| 400 | Invalid input. `fields` names the problem |
| 422 | No road connects the places |
| 429 | Too many requests from this visitor |
| 502 | A routing, weather or search provider failed |
| 503 | The forecast provider's limit was reached |
