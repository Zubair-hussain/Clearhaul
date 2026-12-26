"""HTTP endpoints. They validate, call a service and return the result."""

from dataclasses import asdict

from django.conf import settings
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import HeatmapSerializer, PlanSerializer
from .services.heatmap import build_heatmap
from .services.places import search_places
from .services.planner import TripRequest, plan_trip

MIN_QUERY_LENGTH = 2


class HealthView(APIView):
    """Liveness check for the host."""

    def get(self, _request: Request) -> Response:
        """Report that the process is up, and which commit it runs."""
        return Response({"status": "ok", "version": settings.VERSION})


class PlacesView(APIView):
    """Place suggestions for the search fields."""

    throttle_scope = "places"

    def get(self, request: Request) -> Response:
        """Return places matching ?q=."""
        query = request.query_params.get("q", "").strip()[:120]
        if len(query) < MIN_QUERY_LENGTH:
            return Response({"places": []})
        return Response({"places": [asdict(place) for place in search_places(query)]})


class PlansView(APIView):
    """Trip planning."""

    throttle_scope = "plans"

    def post(self, request: Request) -> Response:
        """Return three scored routes and a recommendation."""
        serializer = PlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        trip = TripRequest(
            origin=(data["origin"]["lat"], data["origin"]["lon"]),
            destination=(data["destination"]["lat"], data["destination"]["lon"]),
            departure=data["departure"],
            load_lb=data["load_lb"],
            interval_miles=data["interval_miles"],
        )
        return Response(plan_trip(trip))


class HeatmapsView(APIView):
    """Corridor weather for the forecast slider."""

    throttle_scope = "heatmaps"

    def post(self, request: Request) -> Response:
        """Return 49 hourly frames for the corridor around the given points."""
        serializer = HeatmapSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        points = [(point["lat"], point["lon"]) for point in data["points"]]
        return Response(build_heatmap(points, data["departure"], data["load_lb"]))
