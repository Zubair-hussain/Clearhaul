"""Geometry helpers. Points are (latitude, longitude) and distances are miles."""

import math
from bisect import bisect_right
from collections.abc import Sequence

Point = tuple[float, float]

EARTH_RADIUS_MILES = 3958.7613
MILES_PER_DEGREE = 69.0


def distance_miles(a: Point, b: Point) -> float:
    """Great-circle distance between two points."""
    lat_a, lat_b = math.radians(a[0]), math.radians(b[0])
    half_lat = (lat_b - lat_a) / 2
    half_lon = math.radians(b[1] - a[1]) / 2
    h = math.sin(half_lat) ** 2 + math.cos(lat_a) * math.cos(lat_b) * math.sin(half_lon) ** 2
    return 2 * EARTH_RADIUS_MILES * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[Point]) -> list[float]:
    """Running distance from the first point to each point."""
    total = 0.0
    miles = [0.0]
    for previous, current in zip(points, points[1:]):
        total += distance_miles(previous, current)
        miles.append(total)
    return miles


def interpolate(xs: Sequence[float], ys: Sequence[float], x: float) -> float:
    """Linear interpolation over sorted xs, clamped at both ends."""
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    right = bisect_right(xs, x)
    left = right - 1
    share = (x - xs[left]) / (xs[right] - xs[left])
    return ys[left] + (ys[right] - ys[left]) * share


def point_at_mile(points: Sequence[Point], miles: Sequence[float], mile: float) -> Point:
    """The point a given distance along a line."""
    if mile <= miles[0]:
        return points[0]
    if mile >= miles[-1]:
        return points[-1]
    right = bisect_right(miles, mile)
    start, end = points[right - 1], points[right]
    share = (mile - miles[right - 1]) / (miles[right] - miles[right - 1])
    return start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share


def decode_polyline(encoded: str, precision: int = 6) -> list[Point]:
    """Decode a Google-style encoded polyline."""
    scale = 10**precision
    points: list[Point] = []
    index = latitude = longitude = 0
    while index < len(encoded):
        deltas = []
        for _ in range(2):
            shift = value = 0
            while True:
                chunk = ord(encoded[index]) - 63
                index += 1
                value |= (chunk & 0x1F) << shift
                shift += 5
                if chunk < 0x20:
                    break
            deltas.append(~(value >> 1) if value & 1 else value >> 1)
        latitude += deltas[0]
        longitude += deltas[1]
        points.append((latitude / scale, longitude / scale))
    return points


def _offset_from_chord(point: Point, start: Point, end: Point, lon_scale: float) -> float:
    """Distance in degrees of latitude from a point to the segment start-end."""
    x, y = (point[1] - start[1]) * lon_scale, point[0] - start[0]
    dx, dy = (end[1] - start[1]) * lon_scale, end[0] - start[0]
    length_squared = dx * dx + dy * dy
    if length_squared == 0:
        return math.hypot(x, y)
    share = max(0.0, min(1.0, (x * dx + y * dy) / length_squared))
    return math.hypot(x - share * dx, y - share * dy)


def simplify_indices(points: Sequence[Point], tolerance_miles: float) -> list[int]:
    """Douglas-Peucker. Returns the indices to keep, ends included."""
    if len(points) < 3:
        return list(range(len(points)))
    tolerance = tolerance_miles / MILES_PER_DEGREE
    lon_scale = math.cos(math.radians(points[len(points) // 2][0]))
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        farthest, farthest_offset = first, tolerance
        for index in range(first + 1, last):
            offset = _offset_from_chord(points[index], points[first], points[last], lon_scale)
            if offset > farthest_offset:
                farthest, farthest_offset = index, offset
        if farthest != first:
            keep.add(farthest)
            stack.extend([(first, farthest), (farthest, last)])
    return sorted(keep)
