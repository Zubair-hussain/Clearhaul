"""Settings that protect a deployment."""

import importlib

import pytest
from django.core.exceptions import ImproperlyConfigured

import config.settings as project_settings
import config.wsgi


@pytest.fixture(name="reload_settings")
def fixture_reload_settings():
    """Reload settings under a changed environment, then restore them."""
    with pytest.MonkeyPatch.context() as patch:
        yield patch, lambda: importlib.reload(project_settings)
    importlib.reload(project_settings)


def test_production_refuses_to_start_without_a_secret(reload_settings):
    patch, reload = reload_settings
    patch.setenv("DJANGO_DEBUG", "false")
    patch.delenv("DJANGO_SECRET_KEY", raising=False)
    with pytest.raises(ImproperlyConfigured):
        reload()


def test_render_host_and_weather_key_are_picked_up(reload_settings):
    patch, reload = reload_settings
    patch.setenv("DJANGO_SECRET_KEY", "test")
    patch.setenv("RENDER_EXTERNAL_HOSTNAME", "api.example.test")
    patch.setenv("OPEN_METEO_API_KEY", "test-key")
    patch.setenv("RENDER_GIT_COMMIT", "0123456789abcdef")
    loaded = reload()
    assert "api.example.test" in loaded.ALLOWED_HOSTS
    assert loaded.VERSION == "0123456"
    assert loaded.OPEN_METEO_URL.startswith("https://customer-api")


def test_wsgi_application_loads():
    assert callable(config.wsgi.application)
