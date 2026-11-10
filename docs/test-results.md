# Validation results

Updated 7 November 2026. Results are for local execution only; CI has not run remotely.

| Check | Observed result |
|---|---|
| Backend pytest | 91 passed after extraction improvements; includes mocked providers, security and application recreation |
| Ruff check | Passed |
| Ruff formatting | Passed, 28 files checked |
| Bandit application scan | Passed with no reported findings |
| Python dependency audit | No known vulnerabilities found |
| Frontend TypeScript + Vite production build | Passed, Vite 8.3.6 |
| npm audit | Zero vulnerabilities after Vite 8.3.6 upgrade |
| Headless Chrome workflow | 1 passed; registration, manual create at ₹3,600.75, reload persistence, approval unblocks queue, item edit invalidates approval |
| Responsive inspection | Desktop and 375px screenshots inspected; no document horizontal overflow in tested dashboard |
| Alembic fresh SQLite migration + metadata check | Passed in isolated automated test |
| Docker/PostgreSQL | Not executed: Docker engine is not running |
| Live Gnani/Gemini | Not executed during extraction improvements; user reports earlier Gemini connectivity success |

The upstream Starlette TestClient emits an httpx deprecation warning; tests still run. A local dependency-cache linting mistake was corrected by excluding the cache and reinstalling dependencies with --no-cache before passing tests. No package-cache changes are part of the project deliverables.

Validated Markdown fences and local links across 11 project documents with no errors. The six root documents distinguish intended design from observed behavior. Screenshots and browser traces are in ignored test-results output. No production records or live credentials are used in standard tests. Marketing-page layout checkers were not applied to the preserved operational dashboard; the actual desktop/mobile interface was inspected and browser overflow tested.
