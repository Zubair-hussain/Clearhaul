"""API routes."""

from django.urls import path

from .views import HealthView, HeatmapsView, PlacesView, PlansView

urlpatterns = [
    path("health", HealthView.as_view()),
    path("places", PlacesView.as_view()),
    path("plans", PlansView.as_view()),
    path("heatmaps", HeatmapsView.as_view()),
]
