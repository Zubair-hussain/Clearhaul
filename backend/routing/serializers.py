"""Request validation."""

from datetime import datetime, timedelta, timezone

from rest_framework import serializers

from .services.geo import distance_miles
from .services.planner import localize

MAX_LOAD_LB = 80_000
# Forecasts reach 16 days. This leaves room for the drive and the 48 hour slider.
MAX_DAYS_AHEAD = 10
MIN_TRIP_MILES = 1


class PointSerializer(serializers.Serializer):  # pylint: disable=abstract-method
    """A coordinate."""

    lat = serializers.FloatField(min_value=-85, max_value=85)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class PlanSerializer(serializers.Serializer):  # pylint: disable=abstract-method
    """A trip as entered in the form."""

    origin = PointSerializer()
    destination = PointSerializer()
    departure = serializers.RegexField(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")
    load_lb = serializers.FloatField(min_value=1, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_departure(self, value: str) -> datetime:
        """Parse wall-clock time at the origin."""
        try:
            return datetime.strptime(value, "%Y-%m-%dT%H:%M")
        except ValueError as error:
            raise serializers.ValidationError("Enter a real date and time.") from error

    def validate(self, attrs: dict) -> dict:
        """Check the parts that depend on each other."""
        origin, destination = attrs["origin"], attrs["destination"]
        ends = (origin["lat"], origin["lon"]), (destination["lat"], destination["lon"])
        if distance_miles(*ends) < MIN_TRIP_MILES:
            raise serializers.ValidationError(
                {"destination": "Choose a destination away from the origin."}
            )
        departure = localize(attrs["departure"], *ends[0])
        now = datetime.now(timezone.utc)
        if departure < now - timedelta(hours=1):
            raise serializers.ValidationError({"departure": "Choose a time in the future."})
        if departure > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(
                {"departure": f"Forecasts cover departures up to {MAX_DAYS_AHEAD} days ahead."}
            )
        return attrs


class HeatmapSerializer(serializers.Serializer):  # pylint: disable=abstract-method
    """A corridor to draw, described by points along the planned routes."""

    points = PointSerializer(many=True, min_length=2, max_length=1500)
    departure = serializers.DateTimeField(default_timezone=timezone.utc)
    load_lb = serializers.FloatField(min_value=1, max_value=MAX_LOAD_LB)

    def validate_departure(self, value: datetime) -> datetime:
        """Keep the whole 48 hours inside the forecast."""
        now = datetime.now(timezone.utc)
        if not now - timedelta(days=1) < value <= now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError("Outside the forecast range.")
        return value.astimezone(timezone.utc)
