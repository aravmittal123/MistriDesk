# MistriDesk backend

See the [root setup guide](../README.md), [API contracts](../docs/api.md) and [deployment guide](../docs/deployment.md). From this directory: `uv sync --frozen`, `uv run alembic upgrade head`, then `uv run uvicorn app.main:app --port 8001 --no-access-log`. Start the reminder worker separately with `uv run python -m app.workers.reminders`.

Never run development or browser tests against a real workshop database. Alembic creates an empty schema; it does not replace an incompatible existing database. Provider calls need server-side credentials and are mocked in the normal test suite.
