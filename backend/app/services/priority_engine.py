"""Single-technician least-slack heuristic over UTC-normalized calendar intervals."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.core.security import utc


def intervals(workshop, day):
    if day.weekday() not in workshop.working_days or day.isoformat() in workshop.holidays:
        return []
    zone = ZoneInfo(workshop.timezone)
    cursor = datetime.combine(day, workshop.opening_time, zone).astimezone(UTC)
    closing = datetime.combine(day, workshop.closing_time, zone).astimezone(UTC)
    result = []
    for start, end in sorted(workshop.breaks):
        a = datetime.combine(day, time.fromisoformat(start), zone).astimezone(UTC)
        b = datetime.combine(day, time.fromisoformat(end), zone).astimezone(UTC)
        if cursor < a:
            result.append((cursor, a))
        cursor = max(cursor, b)
    if cursor < closing:
        result.append((cursor, closing))
    return result


def work_minutes(workshop, start: datetime, end: datetime) -> float:
    start, end = utc(start), utc(end)
    if end < start:
        return -work_minutes(workshop, end, start)
    zone = ZoneInfo(workshop.timezone)
    day = start.astimezone(zone).date()
    last = end.astimezone(zone).date()
    if (last - day).days > 3660:
        raise ValueError("Scheduling horizon exceeds ten years")
    seconds = 0.0
    while day <= last:
        for a, b in intervals(workshop, day):
            seconds += max(0, (min(b, end) - max(a, start)).total_seconds())
        day += timedelta(days=1)
    return seconds / 60


def advance(workshop, start: datetime, minutes: int) -> tuple[datetime, datetime]:
    start = utc(start)
    day = start.astimezone(ZoneInfo(workshop.timezone)).date()
    remaining = minutes
    first = None
    for _ in range(3661):
        for a, b in intervals(workshop, day):
            a = max(a, start)
            if b <= a:
                continue
            first = first or a
            available = (b - a).total_seconds() / 60
            if remaining <= available:
                return first, a + timedelta(minutes=remaining)
            remaining -= available
        day += timedelta(days=1)
    raise ValueError("No completion within ten-year scheduling horizon")


def schedule(jobs, workshop, now: datetime, inactive_technicians=()):
    now = utc(now)
    results, eligible = [], []
    overrides = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3, None: 4}
    allow_override = getattr(workshop, "preferences", {}).get("allowManualPriorityOverride", True)
    for job in jobs:
        if job.status in {"completed", "cancelled", "ready_for_pickup"}:
            continue
        reason = None
        if not job.parts_available or job.status == "waiting_for_parts":
            reason = "Waiting for parts"
        elif job.approval_required or job.status == "waiting_for_approval":
            reason = "Waiting for customer approval"
        elif job.technician_id in inactive_technicians:
            reason = "Technician unavailable"
        elif job.remaining_minutes is None or job.remaining_minutes <= 0:
            reason = "Repair duration requires confirmation"
        slack = None
        if job.promised_at is not None and job.remaining_minutes is not None:
            try:
                slack = round(
                    work_minutes(workshop, now, job.promised_at) - job.remaining_minutes, 2
                )
            except ValueError:
                reason = "Deadline outside ten-year planning horizon; update the deadline"
        row = {
            "job_id": str(job.id),
            "queue_position": None,
            "slack_minutes": slack,
            "projected_start": None,
            "projected_finish": None,
            "projected_late_minutes": 0,
            "deadline_risk": "unknown",
            "blocked": bool(reason),
            "manual_priority": job.priority if allow_override else None,
            "reason": reason or "Least working-time slack; sequential single-technician heuristic",
        }
        if reason:
            results.append(row)
        else:
            eligible.append((job, row))
    eligible.sort(
        key=lambda pair: (
            overrides[pair[1]["manual_priority"]],
            pair[1]["slack_minutes"] if pair[1]["slack_minutes"] is not None else float("inf"),
            utc(pair[0].promised_at) if pair[0].promised_at else datetime.max.replace(tzinfo=UTC),
            utc(pair[0].created_at),
            str(pair[0].id),
        )
    )
    cursor = now
    for position, (job, row) in enumerate(eligible, 1):
        try:
            start, finish = advance(workshop, cursor, job.remaining_minutes)
        except ValueError:
            row.update(
                blocked=True, reason="Insufficient calendar capacity within planning horizon"
            )
            results.append(row)
            continue
        late = (
            max(0, (finish - utc(job.promised_at)).total_seconds() / 60) if job.promised_at else 0
        )
        row.update(
            queue_position=position,
            projected_start=start.isoformat(),
            projected_finish=finish.isoformat(),
            projected_late_minutes=round(late, 2),
            deadline_risk="high" if late else "low" if job.promised_at else "unknown",
        )
        if job.priority and allow_override:
            row["reason"] = f"Manual {job.priority} override: {job.priority_reason}"
        if late:
            row["reason"] += "; projected finish is after promised delivery"
        cursor = finish
        results.append(row)
    return results
