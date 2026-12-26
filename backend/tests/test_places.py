"""Place search."""

import httpx
import pytest

from routing.services.errors import PlacesError
from routing.services.places import search_places, timezone_at


def feature(name="Chicago", country="US", lat=41.88, lon=-87.63, **extra):
    """A Photon search result."""
    return {
        "properties": {
            "name": name, "countrycode": country, "state": "Illinois",
            "country": "United States", **extra,
        },
        "geometry": {"coordinates": [lon, lat]},
    }  # fmt: skip


def answer(web, *features):
    """Make Photon return the given features."""
    return web.get(host="photon.komoot.io").mock(
        return_value=httpx.Response(200, json={"features": list(features)})
    )


def test_result_has_label_and_timezone(web):
    answer(web, feature())
    place = search_places("Chicago")[0]
    assert (place.name, place.detail) == ("Chicago", "Illinois, United States")
    assert place.timezone == "America/Chicago"


def test_other_countries_duplicates_and_nameless_results_are_dropped(web):
    answer(web, feature("Paris", "FR"), feature(), feature(lat=41.9), feature(name=None))
    places = search_places("x y")
    assert len(places) == 1
    assert places[0].lat == 41.88


def test_street_address_is_used_when_there_is_no_name(web):
    answer(web, feature(None, housenumber="100", street="Main Street", city="Joliet"))
    place = search_places("100 main")[0]
    assert place.name == "100 Main Street"
    assert place.detail == "Joliet, Illinois, United States"


def test_repeat_searches_use_the_cache(web):
    route = answer(web, feature())
    search_places("Chicago")
    search_places("  chicago ")
    assert route.call_count == 1


@pytest.mark.parametrize("response", [httpx.Response(500), httpx.Response(200, json={})])
def test_provider_failure(web, response):
    web.get(host="photon.komoot.io").mock(return_value=response)
    with pytest.raises(PlacesError):
        search_places("Chicago")


def test_timezone_lookup():
    assert timezone_at(39.74, -104.99) == "America/Denver"
