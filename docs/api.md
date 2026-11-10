# API contracts

All business routes use `/api/v1`. JSON inputs reject unknown properties. Resource IDs are UUIDs. Decimal monetary amounts are strings; backend computation is authoritative. Timestamp inputs require timezone offsets. Mutable jobs, workshops and estimates carry versions; stale writes return 409. List offset is nonnegative and limit is 1–200. No user-controlled SQL sorting or arbitrary URL fetches.

| Group | Methods and routes | Access / purpose |
|---|---|---|
| Auth | POST auth/register, auth/login; GET auth/me; POST auth/logout, auth/workshop | Rate-limited public onboarding/login; authenticated switching/logout |
| Membership | POST memberships; PATCH memberships/{id} | Owner; existing account; role changes revoke target sessions |
| Workshop | GET/PATCH workshops/current | Read member; write owner/manager with version |
| Customer/device | GET/POST customers, devices | Workshop members; device customer validated in tenant |
| Technician | GET/POST technicians | Read members; write owner/manager |
| Job | GET/POST jobs; GET/PATCH jobs/{id} | Members; priority overrides owner/manager |
| Estimate | GET/PATCH estimates/{id}; GET estimates/{id}/revisions; POST estimates/{id}/respond | Read members; writes/recorded customer decisions owner/manager |
| Queue | GET queue | Deterministic authoritative schedule and explanation |
| Notifications | GET reminders; PATCH reminders/{id} | Tenant scope, dismissal or timed snooze |
| Metrics | GET dashboard/summary, activities | Actual tenant records, safe audit categories |
| Voice | POST voice/transcribe (multipart audio); POST voice/extract (transcript JSON) | Authenticated, CSRF, per-user rate limits |
| Speech | POST jobs/{id}/speech ({confirmed:true}) | Authorized job; no unapproved estimate amounts |
| System | GET /health, /ready | Process and migrated-database readiness; no secrets |

Login/registration set an opaque HttpOnly session cookie and a separate readable CSRF cookie. Send `X-CSRF-Token` on mutations. `/auth/me` never returns the session token or password hash. Workshop selection rotates the cookie. Cross-workshop objects return 404. CORS permits configured origins only. Ordinary estimate routes do not grant access to anonymous customers.

Minimal create example:

```json
{
  "confirmed": true,
  "customer": {"name": "Example customer"},
  "device_type": "Laptop",
  "brand": "Lenovo",
  "title": "Cooling fan repair",
  "description": "Cooling fan not working",
  "remaining_minutes": 60,
  "estimated_minutes": 60,
  "promised_at": "2026-11-10T19:00:00+05:30",
  "status": "new",
  "items": [{"description": "Labour", "category": "labour", "quantity": "1", "unit_price": "400.50"}]
}
```

Responses include nested authorized customer/device/tasks/estimate data. PATCH jobs sends its current editable fields and expected version. Optional `customer_change`, `device_change` and `estimate_change` are applied in the same transaction; failure rolls the whole operation back. Task replacement preserves sequence. Estimate revision saves item snapshots and calculates each item with Decimal ROUND_HALF_UP to two places, then subtotal minus discount plus explicit tax amount. Tax policy is entered explicitly; no statutory rate is inferred.

Extraction response: `fields` and `draft` contain the same validated draft; `missing_fields`, `ambiguous_fields`, `review_flags`, `warnings`, `deadline`, and `requires_confirmation:true` explain what needs review. `deadline` contains original_text, normalized_at (nullable), requires_confirmation, ambiguity_reason and outside_working_hours. Multiple detected jobs clear the draft and require the technician to separate the transcript; detection is not guaranteed. Audio is size/duration/container validated; filenames cannot contain paths. No audio is retained. Provider errors are safe 502/503/504 responses, without upstream secrets or payloads. Generic error envelope: `{ "error": { "code": "...", "message": "..." }, "request_id": "..." }`.
