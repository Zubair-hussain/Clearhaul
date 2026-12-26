"""Shared HTTP client for the third-party providers."""

import httpx

# A generic product name. Never put user or operator details in here.
HEADERS = {"User-Agent": "weather-truck-routing/1.0"}

client = httpx.Client(
    headers=HEADERS,
    timeout=httpx.Timeout(30.0, connect=8.0),
    limits=httpx.Limits(max_connections=12),
    follow_redirects=True,
)
