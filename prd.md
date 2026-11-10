# MistriDesk product requirements

MistriDesk helps Indian repair workshops turn Hindi/Hinglish repair notes into reviewed job cards, track work and approve accurate estimates. Initial users are laptop/computer workshops; demand, revenue and performance targets remain unvalidated.

## Users and access

| User | Workflow | Permission |
|---|---|---|
| Owner | Set up workshop, staff and operating calendar | Full workshop administration |
| Manager | Customers, jobs, estimates and scheduling | Operational management |
| Technician | Record, review and carry out repairs | Workshop operational work; no member administration |
| Customer | Review a specific estimate | Authenticated authorized review; public capabilities deferred |

## Prioritized requirements and acceptance

| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| R1 | P0 | Registration, login, logout and memberships | Revoked/expired sessions fail; another workshop's IDs return no data |
| R2 | P0 | Customers, devices, technicians and manual jobs | Validated records survive restart; invalid relationships fail |
| R3 | P0 | Explicit job lifecycle and tasks | Invalid transitions and stale versions are rejected |
| R4 | P0 | Itemized estimates and authorized approval | Decimal backend totals prevail over submitted totals; edits invalidate approval |
| R5 | P0 | Deterministic least-slack queue | Working calendar, blocks and overrides affect projected finish; stable ties |
| R6 | P0 | Persistent reminders and real dashboard | Idempotent worker and authenticated polling; database-backed metrics |
| R7 | P0 | Hindi/Hinglish audio and extraction | Bounded upload, real STT, editable validated draft, separate confirmation before save |
| R8 | P0 | Existing frontend integration | Login, manual create, estimate, queue and refresh use real APIs |
| R9 | P1 | Authorized Gnani TTS | Configured provider returns audio; missing configuration never returns fake success |
| R10 | P1 | Workshop calendar/settings | Valid timezone, weekdays and opening interval persist |
| R11 | P2 | Public estimate approval, push and multiple-technician optimization | Separate security and product review before implementation |

## Journeys

Owner registers workshop and operating hours, then signs in. Technician creates customer/device/job manually or records audio, transcribes it, extracts fields and corrects missing prices, duration and deadline before confirming. Manager adds parts/labour items and reviews an estimate; authorized approval unblocks repair. Queue explains urgency. Technician completes tasks, marks ready for pickup, then delivered. Provider errors retain the editable note and allow manual creation. Urgent work uses an explained manual override.

## Quality and boundaries

Security, correctness and persistence precede polish. No customer data, audio or secrets in routine logs. Keyboard support, visible focus and explicit loading/error/empty states are required. CI must cover auth, isolation, concurrency, finance, scheduling and provider failure. Performance claims require measurements. SQLite is local; PostgreSQL is production. No regulatory-compliance claim, autonomous AI saves, invented prices, unsolicited messages or fake operational metrics.

## Dependencies and decisions

Gnani API access and a configured extraction provider are external dependencies; live verification requires credentials. Public customer approval and retention periods require explicit product decisions. Initial scheduling is a sequential single-technician heuristic, not a delivery guarantee. See [architecture](architecture.md), [phases](phases.md) and [design](design.md).
