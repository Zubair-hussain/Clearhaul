"""Errors that the services raise and the API turns into readable responses."""


class ServiceError(Exception):
    """An upstream provider failed in a way the user should hear about."""

    status_code = 502


class RoutingError(ServiceError):
    """No routing engine could answer."""


class NoRouteError(RoutingError):
    """The engines answered, but no road connects the two places."""

    status_code = 422


class WeatherError(ServiceError):
    """The forecast could not be loaded, or has gaps where it is needed."""


class WeatherLimitError(WeatherError):
    """The forecast provider is rate limiting this server."""

    status_code = 503


class PlacesError(ServiceError):
    """The place search provider failed."""
