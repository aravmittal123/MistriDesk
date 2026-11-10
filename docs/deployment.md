# Deployment and operations

## Render deployment

The repository includes [render.yaml](../render.yaml). It defines a Docker web service for React and FastAPI on one HTTPS origin, a reminder worker, and a PostgreSQL database reachable over Render's private network. The web service runs Alembic before deployment and uses `/ready` to check database connectivity. The initial deployment creates a fresh database.

1. In Render, connect the GitHub account and select this repository under **New Blueprint Instance**.
2. Review the three paid resources and the total shown before applying the Blueprint. The plans keep the web and reminder services running continuously. See [Render pricing](https://render.com/pricing).
3. In the web service's **Environment** tab, enter `GNANI_API_KEY` and, for Gemini extraction, `EXTRACTION_PROVIDER=gemini`, `EXTRACTION_API_KEY`, and `EXTRACTION_MODEL`. Set `GNANI_TTS_VOICE` if using voice playback. Keep these values in Render's environment settings.
4. After deployment, open the service's HTTPS URL and confirm `/ready` succeeds. Register a demo workshop, save a sample job, and test voice with a synthetic note if the provider keys are configured.

Use the generated `onrender.com` hostname initially. If adding a custom domain, set `PUBLIC_ORIGIN` to that HTTPS origin so cookie requests and host checks match it.

## Release gates

Run all checks in [README](../README.md), verify PostgreSQL and browser workflows, configure providers and test them with authorized non-sensitive clips, review [security limitations](security-review.md), and test backup restoration.

## Containers

`compose.yaml` provides PostgreSQL, API, reminder worker and static frontend/reverse proxy. The database has no published host port. The web listener binds loopback port 8080. Install/run Docker first; image builds and PostgreSQL have not been verified on this machine.

Prepare `backend/.env` outside source control:

- ENVIRONMENT=production; DEBUG=false; DB_ECHO=false; COOKIE_SECURE=true.
- DATABASE_URL=postgresql+asyncpg://mistridesk:URL_ENCODED_PASSWORD@db:5432/mistridesk.
- CORS_ORIGINS is a JSON array containing your exact HTTPS frontend origin.
- TRUSTED_HOSTS includes your domain and 127.0.0.1 for container health checks.
- Set provider values only if enabling voice/extraction. Missing providers remain unavailable; manual operations continue.
- Set POSTGRES_PASSWORD securely for Compose interpolation; match the URL-encoded database credential. Do not use the test values from CI.

```sh
docker compose build
docker compose up -d db
docker compose run --rm api .venv/bin/alembic upgrade head
docker compose up -d api worker web
```

Run migrations as one controlled job before starting application workers. Do not run them automatically from every API process. The initial revision expects an empty schema; for an existing unrelated database, back up, inspect schema and plan explicit incremental migrations. Never stamp an incompatible database as migrated or replace a real database with a test file.

Put a trusted HTTPS reverse proxy in front of loopback port 8080. Production cookies are Secure and will not authenticate on ordinary HTTP. Configure explicit host/origin settings; allow no public database access. The frontend image runs as an unprivileged nginx user, API/worker as a non-root Python user. Set memory/concurrency/body-size and request-time limits at the ingress; avoid request-body/access-cookie logging. Maintain images and dependency locks.

## Reminders and shutdown

Run at least one reminder worker. It atomically marks due in-app notifications delivered; overlapping workers use conditional updates and are idempotent. No external notification is sent. Browser polling observes persistent state; it is not browser push. Snoozed reminders become eligible later. Worker failures log only a safe category and retry on the next cycle. API lifespan closes HTTP/DB resources on shutdown.

## Backup, retention and observability

Use PostgreSQL backups and test restore in isolation before rollout; restrict backup access. For SQLite development, stop writes before copying the database. Never commit DB files. Audio is processed in bounded memory/spooled upload buffers and upload handles are closed; no permanent recording store is used. Transcripts exist only in the user's draft/provider request, unless the technician explicitly saves chosen details as repair notes. Provider-side retention must be reviewed with the provider. Workshop records/audit history remain until an authorized retention/deletion policy is implemented; there is no blanket compliance claim.

Log route templates, status, duration and generated correlation IDs only. Monitor readiness, 5xx/429 rates, worker health, database/storage capacity and provider timeouts. Health endpoints do not expose infrastructure details. Do not enable SQL echo or production tracebacks.
