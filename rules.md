# Engineering rules

Follow [PRD](prd.md) and [architecture](architecture.md). Preserve existing UI and real database files. Newer explicit user directions supersede earlier plans; record material decisions in [memory](memory.md).

## Stack and code

Python 3.11+, FastAPI, Pydantic v2/pydantic-settings, SQLAlchemy 2 async, Alembic, SQLite/aiosqlite locally, PostgreSQL/asyncpg in production, HTTPX, uv, Argon2id, Ruff, pytest/pytest-asyncio. Reuse existing compatible dependencies and lock them. Typed small modules, thin handlers, explicit transactions, parameterized SQL, trust-boundary validation and safe structured errors. No empty architecture scaffolding or unnecessary orchestration packages.

## Security invariants

Every tenant query and referenced object is authorized. Session expiry/revocation, role checks, CSRF, exact CORS, login/upload rate limits, bounded pagination, payload/audio limits and server-only secrets are mandatory. Never print .env, token values, customer records or raw audio. Production rejects unsafe cookies/debug/database/origins. No destructive migration or overwrite of user data. Concurrent edits require versions. Public estimate links are not ordinary authenticated estimate endpoints; defer until scoped hashed expiring/version-bound capabilities are implemented and tested.

## AI and money

Transcripts are untrusted data and cannot alter instructions or execute code/tools. Schema validate output and show missing/ambiguous fields. Human confirmation precedes job writes. No invented part prices or durations, autonomous messages, fake provider success or AI-calculated authoritative totals/queue order. Decimal backend calculations and fixed precision storage; frontend totals are display-only. Verify current provider documentation, authentication and request schema; credentials unavailable means mock-tested adapter only.

Extraction retries are limited to one retry after an explicit Gemini HTTP 503; no retry follows a timeout, 429, or uncertain connection failure. Even a 503 retry may incur a charge. Never log transcripts, provider error bodies or credential-bearing headers. Multiple-job detection is a review aid, not a guarantee; clear combined fields whenever detected. Relative deadlines use the server clock and workshop calendar; vague, conflicting or timezone-transition times never acquire invented clock times.

## Errors and checks

400 invalid operation, 401 invalid/expired session, 403 role/CSRF, 404 absent or foreign object, 409 stale version/state conflict, 413 oversized upload, 415 unsupported format, 422 schema failure, 429 bounded rate limit, 502 upstream invalid/failure, 503 unconfigured/unavailable, 504 upstream timeout, 500 safe internal error. No production tracebacks or silent success. Correlation IDs accompany errors/logs.

Test financial rounding, state transitions, work calendars/timezones, persistence, sessions/CSRF, two-tenant isolation, upload validation, provider failure, prompt injection boundaries, concurrency and idempotent reminders. CI mocks paid providers. Run uv sync, Ruff check/format check, pytest, Bandit and dependency audit. Frontend must build and critical journeys need browser verification. Record actual results and unresolved failures; never claim checks ran when they did not.
