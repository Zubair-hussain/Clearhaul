"""Logging setup: the console for the host, rotating files for the logs folder."""

from pathlib import Path

MAX_BYTES = 1_000_000
BACKUPS = 5


def _file_handler(path: Path, level: str) -> dict:
    return {
        "class": "logging.handlers.RotatingFileHandler",
        "filename": str(path),
        "maxBytes": MAX_BYTES,
        "backupCount": BACKUPS,
        "encoding": "utf-8",
        "delay": True,
        "formatter": "line",
        "level": level,
    }


def build_logging(directory: Path, level: str) -> dict:
    """A dictConfig that writes app.log and error.log inside the directory."""
    directory.mkdir(parents=True, exist_ok=True)
    handlers = ["console", "app_file", "error_file"]
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"line": {"format": "{asctime} {levelname} {name} {message}", "style": "{"}},
        "handlers": {
            "console": {"class": "logging.StreamHandler", "formatter": "line"},
            "app_file": _file_handler(directory / "app.log", level),
            "error_file": _file_handler(directory / "error.log", "ERROR"),
        },
        "loggers": {
            "routing": {"handlers": handlers, "level": level, "propagate": False},
            "django": {"handlers": handlers, "level": "WARNING", "propagate": False},
        },
    }
