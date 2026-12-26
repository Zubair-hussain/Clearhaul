"""The logs folder and what goes into it."""

import logging
import logging.config

from config.logging import build_logging


def test_folder_is_created_and_errors_get_their_own_file(tmp_path):
    folder = tmp_path / "logs"
    settings = build_logging(folder, "INFO")
    settings["loggers"] = {"sample": settings["loggers"]["routing"]}
    logging.config.dictConfig(settings)
    logger = logging.getLogger("sample")
    logger.info("trip planned")
    logger.error("provider down")
    for handler in list(logger.handlers):
        handler.close()
        logger.removeHandler(handler)
    assert "trip planned" in (folder / "app.log").read_text()
    assert "provider down" in (folder / "app.log").read_text()
    assert "trip planned" not in (folder / "error.log").read_text()
    assert "provider down" in (folder / "error.log").read_text()


def test_requests_are_logged_without_search_text(api, monkeypatch):
    lines = []
    monkeypatch.setattr(
        "routing.middleware.logger.info", lambda text, *args: lines.append(text % args)
    )
    api.get("/api/places", {"q": "x"})
    assert lines[0].startswith("GET /api/places 200 ")
    assert "q=" not in lines[0]
