# MistriDesk

Repair workshop management with a preserved React interface and a persistent FastAPI backend. Hindi/Hinglish voice is an optional configured workflow; manual operations work without AI credentials.

## Local development (PowerShell)

Prerequisites: Python 3.11–3.13, uv, Node 22.12+ and npm. Run from this project directory. The original `backend/mistridesk.db` was inspected read-only: it had no tables. It has not been changed by implementation tests. Back up any database before running migrations; do not stamp or replace a database containing an unknown schema.

Terminal 1:

```powershell
Set-Location backend
uv sync --frozen
# Optional: copy .env.example to .env only if .env does not already exist.
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001 --no-access-log
```

Terminal 2:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Terminal 3, for persistent reminder delivery:

```powershell
Set-Location backend
uv run python -m app.workers.reminders
```

Open [MistriDesk locally](http://127.0.0.1:5173). Create your own workshop account with a password of at least 12 characters. No demo account or seed records are installed. The frontend proxies `/api/v1` to port 8001, sends credentials and CSRF headers, and polls every 30 seconds. Registration may be disabled with `ALLOW_REGISTRATION=false` after onboarding. Staff must have registered accounts before the owner can add them to a workshop; no email is sent.

## Workflow

Create a manual job with customer/device details, tasks, prices, duration and a delivery date. Save a draft for approval or create an eligible job when approval is not required. Use an authorized estimate preview to record the customer's decision. Owner/manager can edit an itemized estimate; a new revision invalidates prior approval. Start repair, mark ready, then completed. Queue and operational metrics come from the database. The queue models one shared sequential bench; per-technician availability/parallel optimization is a later feature.

Record up to 30 seconds, transcribe, extract and review every field before saving a voice job. Browser audio is converted to mono 16 kHz WAV before upload. Microphone access requires localhost or HTTPS. Missing provider configuration returns an explicit error and leaves manual entry available.

## Provider configuration

Set server-only values in `backend/.env` using [the example](backend/.env.example). Never put keys in frontend files, URLs, source control or chat. Gnani uses `GNANI_API_KEY`, configured STT/TTS URLs, TTS model and a matching catalog voice. Structured extraction uses `EXTRACTION_PROVIDER=gemini`, `EXTRACTION_API_KEY` and `EXTRACTION_MODEL`; select an account-supported model with JSON-schema output. Optional `EXTRACTION_URL` is an administrator-controlled HTTPS endpoint override, not user input. Extraction never writes records and returns missing fields, warnings and mandatory confirmation.

Adapters follow [Gnani REST STT](https://docs.gnani.ai/api/STT/speech-to-text), [Gnani REST TTS](https://docs.gnani.ai/api/TTS/tts-inference) and [Gemini structured output](https://ai.google.dev/gemini-api/docs/generate-content/structured-output). Extraction retries only once after an explicit HTTP 503; that retry may incur additional cost. Other uncertain failures are not retried automatically. Run `uv run python scripts/test_extraction_api.py` from `backend` only when you explicitly want a billable live smoke test. Normal tests mock the provider.

## API and validation

Development API documentation: [Swagger UI](http://127.0.0.1:8001/docs). See [API contracts](docs/api.md), [architecture](architecture.md), [engineering rules](rules.md), [roadmap](phases.md), [design](design.md), [security review](docs/security-review.md) and [working memory](memory.md).

```powershell
Set-Location backend
uv run ruff check .
uv run ruff format --check .
uv run pytest
uv run bandit -r app -q
uv run pip-audit --local
```

```powershell
Set-Location frontend
npm run build
npm audit
# With backend and frontend running on an isolated test database:
npx playwright test
```

Browser tests create clearly named test accounts/jobs. Use a separate `DATABASE_URL` for those tests, never production. Unit/API tests create temporary databases automatically; migration tests verify a fresh Alembic upgrade and metadata agreement. No paid AI calls are required.

## Production

Follow [the deployment guide](docs/deployment.md) to host the React app, FastAPI, PostgreSQL, and the reminder worker. Set the AI provider credentials in the hosting environment to enable voice transcription and AI extraction.

[Watch the 2:22 demo](MistriDesk-Demo.mp4) or [read the timed voiceover](MistriDesk-Voiceover-Script.md).
