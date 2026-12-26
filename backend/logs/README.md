# Logs

The API writes here while it runs. Log files are ignored by git.

| File | Contents |
| --- | --- |
| `app.log` | Every request with its status and duration, plus warnings |
| `error.log` | Errors only, with tracebacks |

Files rotate at 1 MB and five old copies are kept. Set `LOG_DIR` to write
somewhere else and `LOG_LEVEL` to change the detail. Search text, coordinates
and request bodies are never logged.
