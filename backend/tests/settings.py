"""Project settings with a throwaway secret, for the test run only."""

# pylint: disable=wildcard-import,unused-wildcard-import,wrong-import-position
import os
import tempfile

os.environ.setdefault("DJANGO_SECRET_KEY", "tests-only")
os.environ.setdefault("LOG_DIR", tempfile.mkdtemp(prefix="clearhaul-logs-"))

from config.settings import *
