# Project working memory

## Voice recording and interface simplification — 7 November 2026

Root cause: recorder.onstop only created a local audio preview; transcription required a detached manual action. The preview also contained a hardcoded backend-offline label. Changed stop to automatically convert/upload audio, then extract an editable draft, with visible progress, provider errors and retry. Keys were checked only for configured/nonempty status: both Gnani and extraction keys are present; their live validity was not tested. No paid speech requests were made. Removed sample/demo controls and the large three-panel creator; replaced it with Record → Check details → Save and collapsed optional fields. Reduced primary navigation, hid administration from technicians and removed route/database implementation labels. Browser tests use intercepted speech/extraction requests and a separate SQLite test database; stopping a real browser recording automatically filled fields without saving a job. Existing manual/approval workflow passed. Production frontend build passed; 11 provider tests and scoped Ruff check passed. Original user server processes and database were not stopped or changed. Temporary test servers are stopped after verification.

## Extraction milestone — 7 November 2026

Implemented a separate provider protocol, Gemini adapter, strict draft validators, safe categorized provider failures, bounded explicit-503 retry, base/full Gemini URL handling, multiple-job review guard, and deterministic timezone/workshop-calendar deadline parsing. The existing frontend `fields`/`warnings` response remains available; no frontend or database model changes. Final verification: `uv run ruff check .` passed; `uv run ruff format --check .` passed (28 files); `uv run pytest -q --tb=short` passed 91 tests with one upstream Starlette/httpx deprecation warning. Tests use mocked providers, including authorization and CSRF. The user reported a previous successful standalone Gemini test with gemini-3.5-flash; that establishes prior connectivity only. The revised adapter and live provider accuracy have not been tested against a paid API in this task. Gnani Evon remains unavailable pending an actual API contract and access. Next: explicitly run the billable smoke test when the user requests it, then review real Hindi/Hinglish examples with technician confirmation.

## Project status
Updated 7 November 2026. Extraction improvements implemented and mock-tested; external production release gates remain.

## Completed work
Created six foundation documents. Added normalized business models, initial Alembic migration, Argon2id/server sessions/CSRF, scoped APIs, estimates/revisions, deterministic work-calendar scheduler, reminders/worker, bounded Gnani/Gemini adapters and provider mocks. Preserved React UI, restored Vite entry/styling and wired authentication/data/mutations. Initial migration generated and upgraded on a separate database. Executed pytest: 43 passed (one upstream TestClient deprecation warning). Executed frontend production build: passed. Upgraded Vite to 8.3.6 after dependency audit; npm reports zero vulnerabilities. Added tzdata for Windows timezone handling. Lint accidentally included .uv-cache; excluded it and reinstalled all dependencies with --no-cache before tests.

## Current work
Local implementation and validation finished. Added itemized estimate editing, staff creation, workshop switching, transactional job/customer/device/estimate updates and settings persistence. Original mistridesk.db inspected read-only: no tables; it remains unchanged. Test servers used browser-test.db and are being stopped.

## Next action
Run the documented setup against the intended database, then verify PostgreSQL/container behavior and live providers before production release.

## Known issues
No Git repository at workspace root. PostgreSQL/container tests pending because Docker engine is unavailable. Single-technician scheduler only. Customer approval is recorded by authorized staff; no public approval capability links, password-reset flow or browser push. Remaining details: docs/security-review.md.

## External blockers
The user reports a successful earlier Gemini connectivity test; this session did not independently verify credentials or run the revised adapter live. Gnani live access remains unverified. PostgreSQL and container execution unverified; CI not executed remotely. Complete Shelf excluded by user's selected full MistriDesk scope.

## Final verification
43 pytest tests passed, one upstream Starlette/httpx deprecation warning. Ruff check and format check passed (24 files). Bandit passed. Python dependency audit: no known vulnerabilities. npm audit: zero vulnerabilities. Final TypeScript/Vite build passed. Headless Chrome: one end-to-end workflow passed, covering registration, manual job with ₹3,600.75 server total, reload persistence, approval unblocking queue, price revision invalidating approval, reduced-motion mode and no horizontal overflow at 375px. Desktop/mobile screenshots inspected. Alembic fresh SQLite upgrade and metadata agreement passed. Markdown/link validation passed for 11 documents. See docs/test-results.md.

## Architecture decisions
Preserve UI; Python modular monolith, async SQLAlchemy, SQLite local/PostgreSQL production. Secure server sessions with CSRF, tenant scoping, Decimal money, deterministic scheduling and persistent reminder worker. AI drafts never save without confirmation. Public customer links deferred.
