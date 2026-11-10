# Security review — 6 November 2026

This is an implementation review and automated-test record, not an independent penetration test or regulatory certification.

## Implemented controls

- Argon2id password hashing; normalized emails; generic login errors; persistent atomic login rate limits. Opaque random sessions are hashed at rest, expire and revoke on logout or role change; login/workshop switching rotates tokens.
- HttpOnly session cookies, readable separate CSRF nonce, constant-time CSRF comparison, SameSite=Lax and mandatory Secure cookies in production. Exact CORS/origin and trusted-host checks. Production rejects debug, SQL echo, HTTP frontend origins and SQLite.
- Session workshop membership is verified on each protected request. Object queries and referenced customer/device/technician IDs are scoped. Role checks protect estimates, workshop administration and priority overrides. No anonymous operational endpoints or public estimate capabilities.
- Strict Pydantic inputs, bounded list pagination, explicit job transitions, expected versions and SQLAlchemy optimistic concurrency. Job/customer/device/estimate edits are transactional; failed revisions roll back. SQLAlchemy parameterized queries and SQLite foreign keys are enabled.
- Money uses Decimal and fixed precision; frontend totals never become authoritative. Price changes invalidate approval and preserve snapshots.
- Upload request and audio limits, safe filenames, actual format/duration checks, bounded provider responses, timeouts and no arbitrary user URL fetching. Gemini extraction retries once after an explicit HTTP 503; the retry may incur a charge. Other provider POSTs and uncertain failures are not retried automatically. Recordings are not permanently stored. Provider credentials stay server-side; production frontend has no provider keys.
- Extraction has no tools or database capability, validates structured fields and requires a separate human-confirmed save. Tests include hostile transcript text and malformed provider output.
- Logs contain route templates, status, duration and generated correlation IDs, with no request body, customer data, cookies or upstream error payload. Structured errors suppress tracebacks. Production API documentation is disabled. Static frontend config supplies CSP; API responses provide no-store, frame and content-type protections.

## Verification and remaining release gates

API tests cover two-workshop reads/writes/references, CSRF/origin, expiry/revocation/rotation, rate limits, role denial, stale writes, financial rollback, reminders, payload/audio limits and provider failure. Scheduler tests cover weekends, holidays, breaks, DST, ties, blocks and overdue work. Browser testing covers registration, manual creation, refresh, approval/unblocking, item-price revision and mobile overflow. Current exact results are in [test-results.md](test-results.md).

Bandit and package audits were executed; see that report. No independent security audit, live provider verification or PostgreSQL/container run has occurred locally. CI configuration exists but has not run remotely because this directory has no Git repository/remote.

## Limitations and operational decisions

- Initial scheduling models one shared sequential technician bench. It is a heuristic; projected completion is not a guarantee. Missing duration/deadline requires review. Inactive technicians are excluded; vacation calendars and parallel technician capacity are not modeled.
- Owners/managers record customer approval in the authenticated workshop workflow. Public customer approval links, customer accounts, MFA, password reset, invitation email and browser push are not implemented.
- Audio is not retained by the application, but provider-side data processing/retention must be reviewed before sending real customer recordings. A workshop record export/deletion/retention workflow remains a product decision; do not claim compliance.
- Rate limiting uses the directly connected client IP and authenticated user identity. Put a trusted ingress in front of production, set body/time/concurrency limits, restrict origins/hosts and configure forwarded-header trust explicitly. Avoid untrusted X-Forwarded-For overrides.
- A matching PostgreSQL schema is configured for CI migration checks; full PostgreSQL API/concurrency testing and backup restoration remain release gates. Test data is separate from the original database.
- No destructive deletion APIs or public sharing were introduced. Ownership transfer and last-owner removal need a dedicated reviewed workflow.
