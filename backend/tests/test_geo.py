"""Geometry helpers."""

import pytest

from routing.services import geo

from .factories import encode_polyline


def test_distance_matches_a_known_pair():
    chicago, denver = (41.8781, -87.6298), (39.7392, -104.9903)
    assert geo.distance_miles(chicago, denver) == pytest.approx(919, abs=3)


def test_cumulative_miles_adds_up():
    points = [(40, -90), (41, -90), (42, -90)]
    miles = geo.cumulative_miles(points)
    assert miles[0] == 0
    assert miles[2] == pytest.approx(geo.distance_miles(points[0], points[2]))


@pytest.mark.parametrize(("x", "expected"), [(-1, 10), (0, 10), (0.5, 15), (1.5, 25), (9, 30)])
def test_interpolate(x, expected):
    assert geo.interpolate([0, 1, 2], [10, 20, 30], x) == expected


@pytest.mark.parametrize(
    ("mile", "expected"), [(-5, (40, -90)), (5, (40.5, -90)), (10, (41, -90)), (20, (41, -90))]
)
def test_point_at_mile(mile, expected):
    assert geo.point_at_mile([(40, -90), (41, -90)], [0, 10], mile) == expected


def test_decode_polyline_reads_the_published_example():
    decoded = geo.decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", precision=5)
    assert decoded == [(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)]


def test_decode_polyline_round_trip():
    points = [(41.123456, -87.654321), (41.2, -87.7), (40.9, -88.0)]
    assert geo.decode_polyline(encode_polyline(points)) == points


def test_simplify_drops_points_on_a_straight_line_and_keeps_corners():
    points = [(40, -90), (40.5, -90), (41, -90), (41, -89.5), (41, -89)]
    assert geo.simplify_indices(points, 0.1) == [0, 2, 4]


def test_simplify_leaves_short_lines_alone():
    assert geo.simplify_indices([(1, 1), (2, 2)], 1) == [0, 1]


def test_simplify_handles_a_closed_loop():
    assert geo.simplify_indices([(40, -90), (41, -90), (40, -90)], 0.1) == [0, 1, 2]
