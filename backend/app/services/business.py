from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import Principal, require_role, utc
from app.models.records import (
    AuditLog,
    Customer,
    Device,
    Estimate,
    EstimateItem,
    EstimateRevision,
    Job,
    JobTask,
    Reminder,
    Session,
    Technician,
)
from app.models.workshop import Workshop
from app.schemas import EstimateUpdate, JobCreate, JobFields, JobUpdate

TRANSITIONS = {
    "new": {
        "diagnosing",
        "waiting_for_approval",
        "waiting_for_parts",
        "ready_to_start",
        "in_progress",
        "cancelled",
    },
    "diagnosing": {
        "waiting_for_approval",
        "waiting_for_parts",
        "ready_to_start",
        "in_progress",
        "cancelled",
    },
    "waiting_for_approval": {"ready_to_start", "cancelled"},
    "waiting_for_parts": {"ready_to_start", "waiting_for_approval", "cancelled"},
    "ready_to_start": {"in_progress", "waiting_for_approval", "waiting_for_parts", "cancelled"},
    "in_progress": {"waiting_for_parts", "waiting_for_approval", "ready_for_pickup", "cancelled"},
    "ready_for_pickup": {"completed", "in_progress", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}


def money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def scoped(db: AsyncSession, model, identity: UUID, workshop_id: UUID):
    record = await db.scalar(
        select(model).where(model.id == identity, model.workshop_id == workshop_id)
    )
    if not record:
        raise HTTPException(404, "Record not found")
    return record


def check_version(record, version: int):
    if record.version != version:
        raise HTTPException(409, "Record changed; refresh before retrying")


def audit(db: AsyncSession, p: Principal, action: str, job_id=None):
    db.add(
        AuditLog(
            workshop_id=p.workshop.id,
            actor_id=p.user.id,
            job_id=job_id,
            action=action,
            created_at=datetime.now(UTC),
        )
    )


async def replace_tasks(db, job, tasks):
    await db.execute(
        delete(JobTask).where(JobTask.job_id == job.id, JobTask.workshop_id == job.workshop_id)
    )
    for i, task in enumerate(tasks):
        db.add(JobTask(workshop_id=job.workshop_id, job_id=job.id, sequence=i, **task.model_dump()))


async def revise_estimate(db: AsyncSession, estimate: Estimate, payload: EstimateUpdate):
    check_version(estimate, payload.version)
    old_items = (
        await db.scalars(
            select(EstimateItem).where(
                EstimateItem.estimate_id == estimate.id,
                EstimateItem.workshop_id == estimate.workshop_id,
            )
        )
    ).all()
    db.add(
        EstimateRevision(
            workshop_id=estimate.workshop_id,
            estimate_id=estimate.id,
            version=estimate.version,
            snapshot={
                "status": estimate.status,
                "total": str(estimate.total),
                "subtotal": str(estimate.subtotal),
                "discount": str(estimate.discount),
                "tax": str(estimate.tax),
                "approved_at": utc(estimate.approved_at).isoformat()
                if estimate.approved_at
                else None,
                "items": [
                    {
                        "description": i.description,
                        "category": i.category,
                        "quantity": str(i.quantity),
                        "unit_price": str(i.unit_price),
                        "total": str(i.total),
                    }
                    for i in old_items
                ],
            },
        )
    )
    await db.execute(
        delete(EstimateItem).where(
            EstimateItem.estimate_id == estimate.id,
            EstimateItem.workshop_id == estimate.workshop_id,
        )
    )
    subtotal = Decimal(0)
    for item in payload.items:
        total = money(item.quantity * item.unit_price)
        subtotal += total
        db.add(
            EstimateItem(
                workshop_id=estimate.workshop_id,
                estimate_id=estimate.id,
                total=total,
                **item.model_dump(),
            )
        )
    if payload.discount > subtotal:
        raise HTTPException(422, "Discount cannot exceed subtotal")
    total = money(subtotal - payload.discount + payload.tax)
    if total > Decimal("999999999999.99"):
        raise HTTPException(422, "Estimate exceeds supported monetary range")
    estimate.subtotal, estimate.total = subtotal, total
    estimate.discount, estimate.tax = payload.discount, payload.tax
    estimate.status, estimate.approved_at = "draft", None
    estimate.version += 1
    await db.flush()


async def refresh_reminders(db: AsyncSession, job: Job, deadline_changed: bool = False):
    now = datetime.now(UTC)
    workshop = await db.get(Workshop, job.workshop_id)
    preferences = workshop.preferences
    desired = {}
    if job.status not in {"completed", "cancelled"}:
        if (
            job.promised_at
            and job.status != "ready_for_pickup"
            and preferences.get("jobStartAlertsEnabled", True)
        ):
            desired["deadline_risk"] = (
                utc(job.promised_at)
                - timedelta(minutes=preferences.get("defaultReminderWindowMinutes", 30)),
                "Promised delivery is approaching",
            )
        if (not job.parts_available or job.status == "waiting_for_parts") and preferences.get(
            "partsRemindersEnabled", True
        ):
            desired["parts_availability"] = (now, "Check required parts availability")
        if job.approval_required or job.status == "waiting_for_approval":
            desired["estimate_approval"] = (now, "Follow up on estimate approval")
        if job.status == "ready_for_pickup" and preferences.get("completionRemindersEnabled", True):
            desired["customer_update"] = (now, "Repair ready; arrange customer pickup")
    existing = (
        await db.scalars(
            select(Reminder).where(
                Reminder.job_id == job.id, Reminder.workshop_id == job.workshop_id
            )
        )
    ).all()
    for row in existing:
        target = desired.pop(row.kind, None)
        if not target:
            row.status = "dismissed"
        elif row.kind == "deadline_risk" and deadline_changed:
            row.scheduled_at, row.status = target[0], "pending"
    for kind, (when, message) in desired.items():
        db.add(
            Reminder(
                workshop_id=job.workshop_id,
                job_id=job.id,
                kind=kind,
                scheduled_at=when,
                status="pending",
                message=message,
            )
        )


async def create_job(db: AsyncSession, p: Principal, payload: JobCreate):
    wid = p.workshop.id
    if payload.status not in {"new", "waiting_for_approval", "waiting_for_parts", "ready_to_start"}:
        raise HTTPException(422, "A new job must begin in an intake state")
    if payload.customer_id:
        customer = await scoped(db, Customer, payload.customer_id, wid)
    elif payload.customer:
        customer = Customer(workshop_id=wid, **payload.customer.model_dump())
        db.add(customer)
        await db.flush()
    else:
        raise HTTPException(422, "Customer details are required")
    if payload.device_id:
        device = await scoped(db, Device, payload.device_id, wid)
        if device.customer_id != customer.id:
            raise HTTPException(422, "Device does not belong to customer")
    else:
        if not payload.brand:
            raise HTTPException(422, "Device brand is required")
        device = Device(
            workshop_id=wid,
            customer_id=customer.id,
            device_type=payload.device_type,
            brand=payload.brand,
            model=payload.model,
            reported_problem=payload.description,
        )
        db.add(device)
        await db.flush()
    if payload.technician_id:
        await scoped(db, Technician, payload.technician_id, wid)
    data = payload.model_dump(include=set(JobFields.model_fields) - {"tasks"})
    job = Job(
        workshop_id=wid,
        customer_id=customer.id,
        device_id=device.id,
        job_number="JOB-" + uuid4().hex[:16].upper(),
        source=payload.source,
        **data,
    )
    db.add(job)
    await db.flush()
    await replace_tasks(db, job, payload.tasks)
    estimate = Estimate(workshop_id=wid, job_id=job.id, currency=p.workshop.currency)
    db.add(estimate)
    await db.flush()
    await revise_estimate(
        db, estimate, EstimateUpdate(version=estimate.version, items=payload.items)
    )
    if payload.approval_required:
        job.approval_required = True
    await refresh_reminders(db, job)
    audit(db, p, "job_created", job.id)
    await db.commit()
    return job


async def update_job(db: AsyncSession, p: Principal, job: Job, payload: JobUpdate):
    check_version(job, payload.version)
    deadline_changed = (utc(job.promised_at) if job.promised_at else None) != (
        utc(payload.promised_at) if payload.promised_at else None
    )
    if payload.technician_id:
        await scoped(db, Technician, payload.technician_id, p.workshop.id)
    if payload.status != job.status and payload.status not in TRANSITIONS[job.status]:
        raise HTTPException(409, f"Cannot transition from {job.status} to {payload.status}")
    estimate = await db.scalar(
        select(Estimate).where(Estimate.job_id == job.id, Estimate.workshop_id == p.workshop.id)
    )
    if payload.status == "in_progress":
        if not payload.parts_available or payload.approval_required:
            raise HTTPException(409, "Repair is blocked by parts or required approval")
        if job.approval_required and (not estimate or estimate.status != "approved"):
            raise HTTPException(409, "Required estimate approval is missing")
        job.started_at = job.started_at or datetime.now(UTC)
    if job.approval_required and not payload.approval_required:
        if not estimate or estimate.status != "approved":
            raise HTTPException(409, "Use the estimate approval workflow to clear approval")
    if payload.customer_change:
        customer = await scoped(db, Customer, job.customer_id, p.workshop.id)
        customer.name, customer.phone = payload.customer_change.name, payload.customer_change.phone
    if payload.device_change:
        device = await scoped(db, Device, job.device_id, p.workshop.id)
        device.brand, device.model = payload.device_change.brand, payload.device_change.model
    for key, value in payload.model_dump(
        exclude={"version", "tasks", "customer_change", "device_change", "estimate_change"}
    ).items():
        setattr(job, key, value)
    if payload.estimate_change:
        require_role(p, "owner", "manager")
        if job.status in {"completed", "cancelled"}:
            raise HTTPException(409, "Closed job estimate cannot change")
        await revise_estimate(db, estimate, payload.estimate_change)
        job.approval_required = True
        if job.status not in {"new", "diagnosing", "waiting_for_parts"}:
            job.status = "waiting_for_approval"
    if job.status in {"ready_for_pickup", "completed"}:
        job.remaining_minutes = 0
    if job.status == "completed":
        job.completed_at = datetime.now(UTC)
    job.version += 1
    await replace_tasks(db, job, payload.tasks)
    await refresh_reminders(db, job, deadline_changed=deadline_changed)
    audit(db, p, "job_updated", job.id)
    await db.commit()
    return job


async def deliver_due(db: AsyncSession) -> int:
    now = datetime.now(UTC)
    await db.execute(delete(Session).where(Session.expires_at <= now))
    result = await db.execute(
        update(Reminder)
        .where(Reminder.status.in_(["pending", "snoozed"]), Reminder.scheduled_at <= now)
        .values(status="delivered", attempts=Reminder.attempts + 1, last_attempt_at=now)
    )
    await db.commit()
    return result.rowcount
