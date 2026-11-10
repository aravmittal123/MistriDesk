# Implementation phases

Each phase depends on its predecessor; security is continuous. P0 requirements map to [prd.md](prd.md). Status starts unverified and changes only with executable evidence in [memory](memory.md).

| Phase | Objective and modules | Deliverable / definition of done | Required tests / security | Status |
|---|---|---|---|---|
| 0 | Audit + six root documents | Verified inventory, consistent contracts | Links and scope checked; secrets excluded | Validated |
| 1 | config, main, DB sessions, tooling | Startable API, readiness, safe settings | Startup/readiness; safe errors/origins | Verified locally |
| 2 | Models + Alembic | Reproducible schema and constraints | Fresh upgrade, persistence; preserve existing DB | SQLite verified; PostgreSQL pending |
| 3 | Auth, membership, session services | R1 login/logout/roles | CSRF, expiry, revocation, two tenants | Verified locally |
| 4 | Customers/devices/technicians/jobs/tasks | R2/R3 transactional CRUD and dashboard | Input, transitions, stale writes, foreign references | Core APIs verified locally |
| 5 | Estimates and items | R4 Decimal totals/versioned approval | Rounding, unauthorized/stale approval | Verified locally |
| 6 | Priority engine/calendar | R5 deterministic explained queue | Working days, holidays/breaks, overdue, missing duration, ties | Verified locally |
| 7 | Reminders/worker | R6 durable idempotent delivery | Duplicate/concurrent work and snooze isolation | Worker logic tested locally |
| 8 | STT/extraction adapters + draft | R7 bounded human-reviewed voice workflow | Invalid audio/output, timeout, injection; live credentials separate | Extraction improved and mock-tested; earlier live connectivity user-reported; current adapter unverified live |
| 9 | TTS adapter | R9 authorized bounded speech | Provider failures; no unconfirmed estimate speech | Implemented and mock-tested; live blocked |
| 10 | Existing React API integration | R8/R10 real forms, refresh, settings, queue | Build + browser journeys; no production mock fallback | Build and Chrome workflow passed |
| 11 | Security/CI/release audit | All critical tests/scans reviewed | Ruff/pytest/Bandit/audits; PostgreSQL and browser evidence | Local scans passed; external release gates open |
| 12 | Docker and operational docs | Local/production guides, worker/migrations | Container/readiness verification; no automatic paid deployment | Files prepared; container run unverified |

Public customer links, browser push, multi-technician optimization and regulatory claims are outside this initial implementation. Provider live checks and external deployment are distinct gates; missing credentials must not block manual workflows.
