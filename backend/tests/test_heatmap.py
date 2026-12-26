"""Corridor grid."""

from routing.services import heatmap
from routing.services.heatmap import build_heatmap, choose_grid

from .factories import START, forecast, line

ROUTE = line((41.0, -90.0), (41.5, -86.0), 20)


def build(monkeypatch, series, load=20_000):
    """Build a grid where every cell has the same forecast."""
    monkeypatch.setattr(
        heatmap, "load_forecasts", lambda points, *args: {point: series for point in points}
    )
    return build_heatmap(ROUTE, START, load)


def test_grid_has_49_complete_frames(monkeypatch):
    grid = build(monkeypatch, forecast(wind=47, rain=0.3))
    size = grid["rows"] * grid["columns"]
    for frames in grid["layers"].values():
        assert len(frames) == 49
        assert all(len(frame) == size for frame in frames)
    assert set(grid["layers"]["risk"][0]) == {3, None}
    assert set(grid["layers"]["rain"][48]) == {0.3, None}


def test_low_risk_is_zero_and_not_empty(monkeypatch):
    assert 0 in build(monkeypatch, forecast())["layers"]["risk"][0]


def test_load_changes_the_risk_layer(monkeypatch):
    grid = build(monkeypatch, forecast(wind=47), load=35_000)
    assert set(grid["layers"]["risk"][0]) == {4, None}


def test_gaps_in_the_forecast_stay_empty(monkeypatch):
    assert set(build(monkeypatch, forecast(wind=None))["layers"]["risk"][0]) == {None}


def test_every_route_point_has_a_filled_cell():
    step, cells = choose_grid(ROUTE)
    assert len(cells) <= heatmap.MAX_CELLS
    assert all((round(lat / step), round(lon / step)) in cells for lat, lon in ROUTE)


def test_long_trips_get_a_coarser_grid():
    short, _ = choose_grid(line((41, -90), (41, -89), 5))
    long, cells = choose_grid(line((41, -120), (41, -75), 60))
    assert long > short
    assert len(cells) <= heatmap.MAX_CELLS
