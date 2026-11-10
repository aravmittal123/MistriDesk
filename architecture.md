# MistriDesk architecture

## Audit, 6 November 2026

Existing: React 18/TypeScript frontend in a large App.tsx, demo seed data/session storage, local scheduling and simulated extraction; API constants are unconnected and use /api. Vite entry HTML, styling setup and React mount are absent. Backend has FastAPI system endpoints, settings, async SQLAlchemy sessions/base and Workshop model, pyproject.toml and uv.lock. Existing mistridesk.db is user data and must be preserved. No repository Git metadata, tests, migrations or authentication were found. Existing behavior has not yet been runtime-verified.

## Proposed design

A modular FastAPI monolith owns security and business state. Routers validate schemas and invoke services; services own transactions and scoped SQLAlchemy access. Small modules may combine repository operations where a separate wrapper adds no value.

```mermaid
flowchart LR
 UI[Existing React UI] --> API[FastAPI /api/v1]
 API --> Auth[Session and workshop authorization]
 Auth --> Services[Business services]
 Services --> DB[(SQLite local / PostgreSQL production)]
 Services --> STT[Gnani Prisma]
 Services --> Extraction[Configured extraction provider]
 Services --> TTS[Gnani Timbre]
 Worker[Reminder worker] --> DB
```

## Data and integrity

All entities have UUID keys; mutable business records have UTC timestamps and versions. Tenant records carry workshop_id. Foreign-key references must match the authorized workshop, including customer/device/technician/job/estimate. Membership has unique (user_id, workshop_id), role and active state. Workshop has calendar, currency, timezone and hours. User has unique normalized email, Argon2id hash and active state. Session stores a hash of an opaque token, user, workshop, CSRF digest and expiry. Customers have contact details; devices belong to customers. Technicians optionally link membership. Jobs have per-workshop unique numbers, state, deadline, remaining duration, parts and approval blocks; tasks belong to jobs. Estimates have versions, approval snapshots, Numeric money columns and item rows with Decimal quantity/unit price. Reminders have unique job/type identity, scheduled time, status and attempts. Audit events record safe change categories and actor, never credentials. Index tenant, status, deadline and foreign-key lookup columns. Enforce SQLite foreign keys. PostgreSQL integration must be tested separately before release.

## API contracts

Prefix /api/v1. Auth: register/login/logout/me and workshop selection. Current workshop and memberships define scope; caller-provided workshop IDs never bypass membership. Groups: customers, devices, technicians, jobs/tasks, estimates/items/respond, queue, reminders, dashboard/summary, workshops/current, voice/transcribe, voice/extract, jobs/{id}/speech. List APIs have bounded pagination/search and allowlisted filters/sort. PATCH carries expected version; conflict is 409. Money is a decimal string at the API boundary. Error shape: {error: {code, message}, request_id}. Health checks reveal no infrastructure detail; readiness checks DB.

### Extraction boundary (7 November 2026)

`voice/extract` requires the existing workshop session and CSRF checks. `ExtractionProvider` defines the model boundary; Gemini is the only configured implementation. The provider receives a bounded untrusted transcript, has no tools, and returns JSON validated by `ExtractionDraft`. The result contains backward-compatible `fields`, `draft`, `missing_fields`, `review_flags`, `warnings`, `deadline`, and `requires_confirmation: true`. No job or estimate is written. Explicit multi-job detection clears the single draft and requests separation. This uses a model flag plus limited deterministic phrases, so it cannot guarantee detection of every multi-job conversation; technicians must review the original transcript.

`EXTRACTION_URL` supports the existing Gemini v1beta base URL and a complete generateContent URL; the configured model is preserved. A single automatic retry is allowed only after an explicit provider 503, which can incur another billable call; timeouts, connection failures, 429 and other statuses are not retried automatically. Response bodies and output tokens are bounded. Errors never forward provider messages. Deadline parsing uses server request time and the authorized workshop's timezone, hours, days and holidays. Only recognized dates with explicit clock times are normalized; ambiguity, past times, closed hours and DST transitions require review. All extracted fields and any normalized time remain drafts requiring human confirmation. Evon is unsupported until its real hosted API contract and access are available.

```mermaid
sequenceDiagram
 participant U as Technician
 participant A as API
 participant P as Providers
 participant D as Database
 U->>A: Bounded audio upload
 A->>P: STT
 P-->>U: Transcript via API
 U->>A: Extraction request
 A->>P: Untrusted transcript as data
 P-->>A: Structured draft
 A-->>U: Validated fields, missing fields, warnings
 U->>A: Edited and explicitly confirmed job
 A->>D: Validated atomic save
```

## Scheduling and reminders

Calculate calendar work minutes until deadline minus remaining minutes; exclude parts/approval blocks, completed/cancelled/pickup work and inactive technicians. Apply explicit overrides then least slack, deadline, creation and ID ties. Simulate sequential working intervals including breaks/holidays. Unknown durations need planning and cannot promise a finish. Projected late minutes are a heuristic risk, not a guarantee. Queue is backend authoritative. Reminder worker uses conditional database updates and idempotent unique keys; polling displays persisted notifications. No tab-closed push claim.

## Security and operations

Opaque server sessions, HttpOnly/SameSite cookies, Secure in production, CSRF headers and exact origins, Argon2id, bounded persistent login rate limits, roles, object authorization and safe errors. Validate upload size, format and actual duration; never fetch user URLs. Provider URLs are administrator configuration only, HTTPS in production, with timeouts and bounded responses. No sensitive transcript logs. Alembic migrations replace production create_all; existing DB adoption requires backup/schema verification. Local frontend proxy targets 127.0.0.1:8001. Production uses same-origin HTTPS, non-root container, PostgreSQL, one reminder worker and controlled migrations. No Redis, Celery, Kafka or Kubernetes needed initially.
