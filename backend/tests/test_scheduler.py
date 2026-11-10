from datetime import datetime, time
from types import SimpleNamespace
from uuid import UUID

import pytest

from app.services.priority_engine import advance, schedule, work_minutes


def workshop(**changes):
    return SimpleNamespace(
        timezone="Asia/Kolkata",
        opening_time=time(9),
        closing_time=time(19),
        working_days=[0, 1, 2, 3, 4, 5],
        holidays=[],
        breaks=[["13:00", "14:00"]],
        **changes,
    )


def moment(value):
    return datetime.fromisoformat(value)


def test_work_minutes_breaks_weekend_and_holiday():
    w = workshop()
    assert (
        work_minutes(w, moment("2026-11-06T12:00:00+05:30"), moment("2026-11-06T15:00:00+05:30"))
        == 120
    )
    assert (
        work_minutes(w, moment("2026-11-08T09:00:00+05:30"), moment("2026-11-08T19:00:00+05:30"))
        == 0
    )
    w.holidays = ["2026-11-06"]
    assert (
        work_minutes(w, moment("2026-11-06T09:00:00+05:30"), moment("2026-11-06T19:00:00+05:30"))
        == 0
    )


def test_advance_crosses_break_and_closed_day():
    w = workshop()
    start, finish = advance(w, moment("2026-11-07T18:30:00+05:30"), 90)
    assert finish == moment("2026-11-09T10:00:00+05:30")
    assert advance(w, moment("2026-11-06T12:30:00+05:30"), 60)[1] == moment(
        "2026-11-06T14:30:00+05:30"
    )


def test_dst_uses_elapsed_work_minutes():
    w = workshop()
    w.timezone = "America/New_York"
    w.opening_time, w.closing_time = time(0), time(4)
    w.working_days, w.breaks = [6], []
    assert (
        work_minutes(w, moment("2026-11-01T00:00:00-04:00"), moment("2026-11-01T04:00:00-05:00"))
        == 300
    )


def job(number, **changes):
    data = dict(
        id=UUID(int=number),
        status="new",
        priority=None,
        priority_reason=None,
        promised_at=moment("2026-11-06T11:00:00+05:30"),
        remaining_minutes=60,
        created_at=moment("2026-11-06T08:00:00+05:30"),
        parts_available=True,
        approval_required=False,
        technician_id=None,
    )
    return SimpleNamespace(**(data | changes))


def test_stable_ties_blocks_missing_duration_and_overrides():
    rows = schedule(
        [
            job(2),
            job(1),
            job(3, parts_available=False),
            job(4, remaining_minutes=None),
            job(5, priority="Critical", priority_reason="Customer urgent"),
        ],
        workshop(),
        moment("2026-11-06T09:00:00+05:30"),
    )
    active = sorted((r for r in rows if not r["blocked"]), key=lambda r: r["queue_position"])
    assert [r["job_id"] for r in active] == [str(UUID(int=5)), str(UUID(int=1)), str(UUID(int=2))]
    assert sum(r["blocked"] for r in rows) == 2
    assert active[-1]["deadline_risk"] == "high"


def test_overdue_and_no_calendar_horizon():
    now = moment("2026-11-06T12:00:00+05:30")
    row = schedule([job(1)], workshop(), now)[0]
    assert row["slack_minutes"] < 0
    assert row["deadline_risk"] == "high"
    w = workshop()
    w.working_days = []
    with pytest.raises(ValueError):
        advance(w, now, 60)
