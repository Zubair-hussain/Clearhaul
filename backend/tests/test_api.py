"""Endpoints, from HTTP request to HTTP response."""

import json
import logging

import httpx
import pytest

from .factories import line, valhalla_trip

CHICAGO, MILWAUKEE = {"lat": 41.88, "lon": -87.63}, {"lat": 43.04, "lon": -87.91}


@pytest.fixture(name="trip")
def fixture_trip(tomorrow):
    """A valid request body."""
    return {
        "origin": CHICAGO,
        "destination": MILWAUKEE,
        "departure": tomorrow.strftime("%Y-%m-%dT%H:%M"),
        "load_lb": 42_000,
        "interval_miles": 25,
    }


@pytest.fixture(name="roads")
def fixture_roads(web):
    """Valhalla answers with straight lines between whatever it is asked for."""
    web.post("https://valhalla1.openstreetmap.de/locate").mock(return_value=httpx.Response(500))

    def reply(request):
        ends = [(p["lat"], p["lon"]) for p in json.loads(request.content)["locations"]]
        points = line(*ends, 100)
        seconds = 60 * 69 * abs(ends[1][0] - ends[0][0]) + 60
        return httpx.Response(200, json={"trip": valhalla_trip(points, seconds)})

    return web.post("https://valhalla1.openstreetmap.de/route").mock(side_effect=reply)


def test_health(api):
    assert api.get("/api/health").json() == {"status": "ok", "version": "local"}


@pytest.mark.usefixtures("roads", "calm_weather")
def test_plan_returns_three_ranked_routes(api, trip):
    response = api.post("/api/plans", trip, format="json")
    assert response.status_code == 200
    body = response.json()
    assert [route["id"] for route in body["routes"]] == ["A", "B", "C"]
    assert body["routes"][0]["checkpoints"][0]["eta"] == body["departure"]
    assert body["routes"][0]["worst_level"] == "low"


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"load_lb": 0}, "load_lb"),
        ({"load_lb": 80_001}, "load_lb"),
        ({"interval_miles": 30}, "interval_miles"),
        ({"departure": "2020-01-01T08:00"}, "departure"),
        ({"departure": "2099-01-01T08:00"}, "departure"),
        ({"departure": "2030-02-31T08:00"}, "departure"),
        ({"departure": "tomorrow"}, "departure"),
        ({"destination": CHICAGO}, "destination"),
        ({"origin": {"lat": 100, "lon": 0}}, "origin"),
        ({"origin": None}, "origin"),
    ],
)
def test_invalid_trips_name_the_field(api, trip, change, field):
    response = api.post("/api/plans", {**trip, **change}, format="json")
    assert response.status_code == 400
    assert list(response.json()["fields"]) == [field]


def test_no_road_is_a_readable_422(api, trip, web):
    web.post("https://valhalla1.openstreetmap.de/route").mock(
        return_value=httpx.Response(400, json={"error_code": 442})
    )
    response = api.post("/api/plans", trip, format="json")
    assert response.status_code == 422
    assert "No truck route" in response.json()["message"]


@pytest.mark.usefixtures("roads")
def test_forecast_limit_is_a_503(api, trip, web):
    web.get(host="api.open-meteo.com").mock(return_value=httpx.Response(429))
    web.get(host="digital.weather.gov").respond(503)
    assert api.post("/api/plans", trip, format="json").status_code == 503


def test_malformed_json_keeps_the_error_shape(api):
    response = api.post("/api/plans", "{", content_type="application/json")
    assert response.status_code == 400
    assert response.json()["fields"] == {}


def test_unexpected_errors_are_not_hidden(api, trip, monkeypatch):
    def fail(_trip):
        raise RuntimeError("bug")

    monkeypatch.setattr("routing.views.plan_trip", fail)
    with pytest.raises(RuntimeError):
        api.post("/api/plans", trip, format="json")


def test_places(api, web):
    web.get(host="photon.komoot.io").mock(return_value=httpx.Response(200, json={"features": []}))
    assert api.get("/api/places", {"q": "zzz"}).json() == {"places": []}


def test_short_place_queries_do_not_call_the_provider(api, web):
    assert api.get("/api/places", {"q": "c"}).json() == {"places": []}
    assert not web.calls


@pytest.mark.usefixtures("calm_weather")
def test_heatmap(api, tomorrow):
    body = {"points": [CHICAGO, MILWAUKEE], "departure": tomorrow.isoformat(), "load_lb": 1000}
    response = api.post("/api/heatmaps", body, format="json")
    assert response.status_code == 200
    assert len(response.json()["layers"]["wind"]) == 49


@pytest.mark.parametrize("departure", ["2020-01-01T00:00:00Z", "2099-01-01T00:00:00Z"])
def test_heatmap_outside_the_forecast(api, departure):
    body = {"points": [CHICAGO, MILWAUKEE], "departure": departure, "load_lb": 1000}
    assert api.post("/api/heatmaps", body, format="json").status_code == 400


def test_visitors_behind_a_proxy_have_separate_limits(api, monkeypatch):
    monkeypatch.setattr("rest_framework.throttling.ScopedRateThrottle.get_rate", lambda _: "1/min")

    def visit(address):
        return api.get("/api/places", HTTP_X_FORWARDED_FOR=address).status_code

    assert [visit("203.0.113.1"), visit("203.0.113.1"), visit("203.0.113.2")] == [200, 429, 200]


@pytest.mark.usefixtures("roads")
def test_the_log_names_the_cause_without_the_address(api, trip, web, caplog):
    web.get(host="api.open-meteo.com").respond(429)
    web.get(host="digital.weather.gov").respond(403)
    logger = logging.getLogger("routing")
    logger.addHandler(caplog.handler)
    try:
        api.post("/api/plans", trip, format="json")
    finally:
        logger.removeHandler(caplog.handler)
    assert "digital.weather.gov answered 403" in caplog.text
    assert "listLatLon" not in caplog.text


def test_the_log_names_the_cause_without_coordinates(api, trip, web, caplog):
    web.get(host="api.open-meteo.com").respond(429)
    web.get(host="digital.weather.gov").respond(403)
    logger = logging.getLogger("routing")
    logger.addHandler(caplog.handler)
    try:
        api.post("/api/plans", trip, format="json")
    finally:
        logger.removeHandler(caplog.handler)
    assert "digital.weather.gov answered 403" in caplog.text
    assert "41." not in caplog.text
