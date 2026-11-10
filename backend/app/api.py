from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, UploadFile
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app import schemas as s
from app.core.config import get_settings
from app.core.security import (
    DUMMY_HASH,
    Principal,
    check_origin,
    hasher,
    issue_session,
    principal,
    rate_limit,
    require_role,
    verify_password,
)
from app.db.session import get_db
from app.models.records import (
    AuditLog,
    Customer,
    Device,
    Estimate,
    EstimateRevision,
    Job,
    Membership,
    Reminder,
    Session,
    Technician,
    User,
)
from app.models.workshop import Workshop
from app.services.business import (
    audit,
    check_version,
    create_job,
    refresh_reminders,
    revise_estimate,
    scoped,
    update_job,
)
from app.services.priority_engine import schedule
from app.services.views import estimate_view, job_views, record

router = APIRouter(prefix="/api/v1")
DB = Depends(get_db)
AUTH = Depends(principal)


async def auth_limit(request, db):
    check_origin(request)
    await rate_limit(db, "auth:" + (request.client.host if request.client else "unknown"), 15, 300)


@router.post("/auth/register", status_code=201)
async def register(
    payload: s.Register, request: Request, response: Response, db: AsyncSession = DB
):
    await auth_limit(request, db)
    if not get_settings().ALLOW_REGISTRATION:
        raise HTTPException(403, "Registration is disabled")
    if await db.scalar(select(User).where(User.email == payload.email)):
        raise HTTPException(409, "Unable to register these details")
    user = User(
        email=payload.email,
        display_name=payload.display_name,
        password_hash=await run_in_threadpool(hasher.hash, payload.password),
    )
    workshop = Workshop(name=payload.workshop_name)
    db.add_all([user, workshop])
    await db.flush()
    db.add(Membership(workshop_id=workshop.id, user_id=user.id, role="owner"))
    db.add(Technician(workshop_id=workshop.id, user_id=user.id, name=user.display_name))
    csrf = await issue_session(db, user, workshop, request, response)
    return {
        "csrf_token": csrf,
        "user": {"id": str(user.id), "display_name": user.display_name},
        "workshop": record(workshop),
    }


@router.post("/auth/login")
async def login(payload: s.Login, request: Request, response: Response, db: AsyncSession = DB):
    await auth_limit(request, db)
    user = await db.scalar(select(User).where(User.email == payload.email))
    valid = await run_in_threadpool(
        verify_password, user.password_hash if user else DUMMY_HASH, payload.password
    )
    if not user or not valid or not user.is_active:
        raise HTTPException(401, "Invalid email or password")
    members = (
        await db.scalars(
            select(Membership)
            .where(Membership.user_id == user.id, Membership.is_active.is_(True))
            .order_by(Membership.id)
        )
    ).all()
    member = next(
        (m for m in members if payload.workshop_id is None or m.workshop_id == payload.workshop_id),
        None,
    )
    workshop = await db.get(Workshop, member.workshop_id) if member else None
    if not workshop or not workshop.is_active:
        raise HTTPException(401, "No active workshop membership")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = await run_in_threadpool(hasher.hash, payload.password)
    csrf = await issue_session(db, user, workshop, request, response)
    return {"csrf_token": csrf, "workshop": record(workshop)}


@router.get("/auth/me")
async def me(p: Principal = AUTH, db: AsyncSession = DB):
    memberships = (
        await db.scalars(
            select(Membership).where(
                Membership.user_id == p.user.id, Membership.is_active.is_(True)
            )
        )
    ).all()
    return {
        "user": {"id": str(p.user.id), "display_name": p.user.display_name, "email": p.user.email},
        "role": p.membership.role,
        "workshop": record(p.workshop),
        "memberships": [record(m) for m in memberships],
    }


@router.post("/auth/logout", status_code=204)
async def logout(response: Response, p: Principal = AUTH, db: AsyncSession = DB):
    await db.delete(p.session)
    await db.commit()
    response.delete_cookie(get_settings().SESSION_COOKIE_NAME, path="/")
    response.delete_cookie("mistridesk_csrf", path="/")


@router.post("/auth/workshop")
async def select_workshop(
    payload: s.SelectWorkshop,
    request: Request,
    response: Response,
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    member = await db.scalar(
        select(Membership).where(
            Membership.user_id == p.user.id,
            Membership.workshop_id == payload.workshop_id,
            Membership.is_active.is_(True),
        )
    )
    target = await db.get(Workshop, payload.workshop_id) if member else None
    if not target or not target.is_active:
        raise HTTPException(404, "Workshop not found")
    csrf = await issue_session(db, p.user, target, request, response)
    return {"csrf_token": csrf, "workshop": record(target)}


@router.post("/memberships", status_code=201)
async def add_member(payload: s.MemberInput, p: Principal = AUTH, db: AsyncSession = DB):
    require_role(p, "owner")
    user = await db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user:
        raise HTTPException(404, "User must register before being added")
    if await db.scalar(
        select(Membership).where(
            Membership.user_id == user.id, Membership.workshop_id == p.workshop.id
        )
    ):
        raise HTTPException(409, "Membership already exists")
    member = Membership(user_id=user.id, workshop_id=p.workshop.id, role=payload.role)
    db.add(member)
    audit(db, p, "membership_created")
    await db.commit()
    return record(member)


@router.patch("/memberships/{identity}")
async def change_member(
    identity: UUID, payload: s.MemberInput, p: Principal = AUTH, db: AsyncSession = DB
):
    require_role(p, "owner")
    member = await scoped(db, Membership, identity, p.workshop.id)
    if member.role == "owner":
        raise HTTPException(409, "Owner role changes require a separate ownership transfer")
    member.role = payload.role
    await db.execute(
        delete(Session).where(
            Session.user_id == member.user_id, Session.workshop_id == p.workshop.id
        )
    )
    audit(db, p, "membership_role_changed")
    await db.commit()
    return record(member)


@router.get("/workshops/current")
async def workshop(p: Principal = AUTH):
    return record(p.workshop)


@router.patch("/workshops/current")
async def edit_workshop(payload: s.WorkshopUpdate, p: Principal = AUTH, db: AsyncSession = DB):
    require_role(p, "owner", "manager")
    check_version(p.workshop, payload.version)
    data = payload.model_dump(exclude={"version", "holidays", "breaks"})
    for key, value in data.items():
        setattr(p.workshop, key, value)
    p.workshop.holidays = [d.isoformat() for d in payload.holidays]
    p.workshop.breaks = [[a.isoformat(), b.isoformat()] for a, b in payload.breaks]
    jobs = (await db.scalars(select(Job).where(Job.workshop_id == p.workshop.id))).all()
    for job in jobs:
        await refresh_reminders(db, job, deadline_changed=True)
    audit(db, p, "workshop_updated")
    await db.commit()
    return record(p.workshop)


@router.get("/customers")
async def customers(
    q: str = Query("", max_length=150),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    query = select(Customer).where(Customer.workshop_id == p.workshop.id)
    if q:
        query = query.where(Customer.name.icontains(q, autoescape=True))
    return [
        record(r)
        for r in (
            await db.scalars(query.order_by(Customer.name, Customer.id).offset(offset).limit(limit))
        ).all()
    ]


@router.post("/customers", status_code=201)
async def add_customer(payload: s.CustomerInput, p: Principal = AUTH, db: AsyncSession = DB):
    row = Customer(workshop_id=p.workshop.id, **payload.model_dump())
    db.add(row)
    audit(db, p, "customer_created")
    await db.commit()
    return record(row)


@router.get("/devices")
async def devices(
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    return [
        record(r)
        for r in (
            await db.scalars(
                select(Device)
                .where(Device.workshop_id == p.workshop.id)
                .order_by(Device.id)
                .offset(offset)
                .limit(limit)
            )
        ).all()
    ]


@router.post("/devices", status_code=201)
async def add_device(payload: s.DeviceInput, p: Principal = AUTH, db: AsyncSession = DB):
    await scoped(db, Customer, payload.customer_id, p.workshop.id)
    row = Device(workshop_id=p.workshop.id, **payload.model_dump())
    db.add(row)
    await db.commit()
    return record(row)


@router.get("/technicians")
async def technicians(p: Principal = AUTH, db: AsyncSession = DB):
    return [
        record(r)
        for r in (
            await db.scalars(
                select(Technician)
                .where(Technician.workshop_id == p.workshop.id)
                .order_by(Technician.name)
            )
        ).all()
    ]


@router.post("/technicians", status_code=201)
async def add_technician(payload: s.TechnicianInput, p: Principal = AUTH, db: AsyncSession = DB):
    require_role(p, "owner", "manager")
    if payload.user_id and not await db.scalar(
        select(Membership).where(
            Membership.user_id == payload.user_id,
            Membership.workshop_id == p.workshop.id,
            Membership.is_active.is_(True),
        )
    ):
        raise HTTPException(404, "Workshop member not found")
    row = Technician(workshop_id=p.workshop.id, **payload.model_dump())
    db.add(row)
    await db.commit()
    return record(row)


@router.get("/jobs")
async def jobs(
    q: str = Query("", max_length=200),
    status: s.Status | None = None,
    priority: str | None = Query(None, max_length=20),
    technician_id: UUID | None = None,
    due_before: datetime | None = None,
    sort: str = Query("created", pattern="^(created|deadline)$"),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    query = select(Job).where(Job.workshop_id == p.workshop.id)
    if q:
        query = query.where(
            or_(
                Job.title.icontains(q, autoescape=True),
                Job.job_number.icontains(q, autoescape=True),
            )
        )
    for field, value in (
        (Job.status, status),
        (Job.priority, priority),
        (Job.technician_id, technician_id),
    ):
        if value is not None:
            query = query.where(field == value)
    if due_before:
        query = query.where(Job.promised_at <= due_before)
    query = query.order_by(Job.promised_at if sort == "deadline" else Job.created_at.desc(), Job.id)
    return await job_views(
        db, (await db.scalars(query.offset(offset).limit(limit))).all(), p.workshop.id
    )


@router.post("/jobs", status_code=201)
async def add_job(payload: s.JobCreate, p: Principal = AUTH, db: AsyncSession = DB):
    if payload.priority:
        require_role(p, "owner", "manager")
        if not p.workshop.preferences.get("allowManualPriorityOverride", True):
            raise HTTPException(409, "Manual priority overrides are disabled")
    job = await create_job(db, p, payload)
    return (await job_views(db, [job], p.workshop.id))[0]


async def queue_rows(db, p):
    rows = (await db.scalars(select(Job).where(Job.workshop_id == p.workshop.id))).all()
    inactive = (
        await db.scalars(
            select(Technician.id).where(
                Technician.workshop_id == p.workshop.id, Technician.active.is_(False)
            )
        )
    ).all()
    return schedule(rows, p.workshop, datetime.now(UTC), inactive)


@router.get("/queue")
async def queue(p: Principal = AUTH, db: AsyncSession = DB):
    return await queue_rows(db, p)


@router.get("/jobs/{identity}")
async def get_job(identity: UUID, p: Principal = AUTH, db: AsyncSession = DB):
    job = await scoped(db, Job, identity, p.workshop.id)
    return (await job_views(db, [job], p.workshop.id))[0]


@router.patch("/jobs/{identity}")
async def edit_job(
    identity: UUID, payload: s.JobUpdate, p: Principal = AUTH, db: AsyncSession = DB
):
    job = await scoped(db, Job, identity, p.workshop.id)
    if p.membership.role == "technician" and payload.priority != job.priority:
        raise HTTPException(403, "Priority overrides require a manager")
    if payload.priority and not p.workshop.preferences.get("allowManualPriorityOverride", True):
        raise HTTPException(409, "Manual priority overrides are disabled")
    await update_job(db, p, job, payload)
    return (await job_views(db, [job], p.workshop.id))[0]


@router.get("/estimates/{identity}")
async def get_estimate(identity: UUID, p: Principal = AUTH, db: AsyncSession = DB):
    return await estimate_view(db, await scoped(db, Estimate, identity, p.workshop.id))


@router.patch("/estimates/{identity}")
async def edit_estimate(
    identity: UUID, payload: s.EstimateUpdate, p: Principal = AUTH, db: AsyncSession = DB
):
    require_role(p, "owner", "manager")
    row = await scoped(db, Estimate, identity, p.workshop.id)
    job = await scoped(db, Job, row.job_id, p.workshop.id)
    if job.status in {"completed", "cancelled"}:
        raise HTTPException(409, "Closed job estimate cannot change")
    await revise_estimate(db, row, payload)
    job.approval_required = True
    if job.status not in {"new", "diagnosing", "waiting_for_parts"}:
        job.status = "waiting_for_approval"
    await refresh_reminders(db, job)
    audit(db, p, "estimate_updated", job.id)
    await db.commit()
    return await estimate_view(db, row)


@router.get("/estimates/{identity}/revisions")
async def estimate_revisions(identity: UUID, p: Principal = AUTH, db: AsyncSession = DB):
    await scoped(db, Estimate, identity, p.workshop.id)
    return [
        record(r)
        for r in (
            await db.scalars(
                select(EstimateRevision)
                .where(
                    EstimateRevision.estimate_id == identity,
                    EstimateRevision.workshop_id == p.workshop.id,
                )
                .order_by(EstimateRevision.version)
            )
        ).all()
    ]


@router.post("/estimates/{identity}/respond")
async def respond(
    identity: UUID, payload: s.EstimateRespond, p: Principal = AUTH, db: AsyncSession = DB
):
    require_role(p, "owner", "manager")
    row = await scoped(db, Estimate, identity, p.workshop.id)
    check_version(row, payload.version)
    job = await scoped(db, Job, row.job_id, p.workshop.id)
    if job.status in {"completed", "cancelled"}:
        raise HTTPException(409, "Closed job cannot be approved")
    row.status, row.customer_note = payload.decision, payload.note
    row.approved_at = datetime.now(UTC) if payload.decision == "approved" else None
    row.version += 1
    job.approval_required = payload.decision != "approved"
    if job.status == "waiting_for_approval" and not job.approval_required:
        job.status = "ready_to_start" if job.parts_available else "waiting_for_parts"
    elif job.approval_required:
        job.status = "waiting_for_approval"
    await refresh_reminders(db, job)
    audit(db, p, "estimate_" + payload.decision, job.id)
    await db.commit()
    return await estimate_view(db, row)


@router.get("/reminders")
async def reminders(
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    return [
        record(r)
        for r in (
            await db.scalars(
                select(Reminder)
                .where(Reminder.workshop_id == p.workshop.id)
                .order_by(Reminder.scheduled_at, Reminder.id)
                .offset(offset)
                .limit(limit)
            )
        ).all()
    ]


@router.patch("/reminders/{identity}")
async def edit_reminder(
    identity: UUID, payload: s.ReminderUpdate, p: Principal = AUTH, db: AsyncSession = DB
):
    row = await scoped(db, Reminder, identity, p.workshop.id)
    row.status = payload.status
    if row.status == "snoozed":
        row.scheduled_at = datetime.now(UTC) + timedelta(minutes=payload.snooze_minutes)
    await db.commit()
    return record(row)


@router.get("/dashboard/summary")
async def dashboard(p: Principal = AUTH, db: AsyncSession = DB):
    from zoneinfo import ZoneInfo

    from app.core.security import utc

    rows = (await db.scalars(select(Job).where(Job.workshop_id == p.workshop.id))).all()
    queue = await queue_rows(db, p)
    now = datetime.now(UTC)
    zone = ZoneInfo(p.workshop.timezone)
    active = [j for j in rows if j.status not in {"completed", "cancelled"}]
    return {
        "total_active": len(active),
        "pending_estimates": await db.scalar(
            select(func.count())
            .select_from(Estimate)
            .where(Estimate.workshop_id == p.workshop.id, Estimate.status != "approved")
        ),
        "upcoming_reminders": await db.scalar(
            select(func.count())
            .select_from(Reminder)
            .where(
                Reminder.workshop_id == p.workshop.id, Reminder.status.in_(["pending", "snoozed"])
            )
        ),
        "due_today": sum(
            bool(
                j.promised_at
                and utc(j.promised_at).astimezone(zone).date() == now.astimezone(zone).date()
            )
            for j in active
        ),
        "overdue": sum(bool(j.promised_at and utc(j.promised_at) < now) for j in active),
        "high_risk": sum(r["deadline_risk"] == "high" for r in queue),
        "completed": sum(j.status == "completed" for j in rows),
        "waiting_for_parts": sum(
            not j.parts_available or j.status == "waiting_for_parts" for j in active
        ),
        "waiting_for_approval": sum(j.approval_required for j in active),
    }


@router.get("/activities")
async def activities(p: Principal = AUTH, db: AsyncSession = DB):
    return [
        record(r)
        for r in (
            await db.scalars(
                select(AuditLog)
                .where(AuditLog.workshop_id == p.workshop.id)
                .order_by(AuditLog.created_at.desc())
                .limit(30)
            )
        ).all()
    ]


@router.post("/voice/transcribe")
async def transcribe(
    request: Request, audio: UploadFile, p: Principal = AUTH, db: AsyncSession = DB
):
    from app.services.providers import transcribe_audio

    await rate_limit(db, "voice:" + str(p.user.id), 10)
    try:
        return await transcribe_audio(request.app.state.http, audio)
    finally:
        await audio.close()


@router.post("/voice/extract")
async def extract(
    payload: s.ExtractInput, request: Request, p: Principal = AUTH, db: AsyncSession = DB
):
    from app.services.extraction import extract_draft

    await rate_limit(db, "extract:" + str(p.user.id), 10)
    return await extract_draft(
        request.app.state.http,
        payload.transcript,
        timezone=p.workshop.timezone,
        opening=p.workshop.opening_time,
        closing=p.workshop.closing_time,
        working_days=p.workshop.working_days,
        holidays=p.workshop.holidays,
    )


@router.post("/jobs/{identity}/speech")
async def speech(
    identity: UUID,
    payload: s.SpeechInput,
    request: Request,
    p: Principal = AUTH,
    db: AsyncSession = DB,
):
    from app.services.providers import synthesize

    job = await scoped(db, Job, identity, p.workshop.id)
    await rate_limit(db, "speech:" + str(p.user.id), 10)
    estimate = await db.scalar(
        select(Estimate).where(Estimate.job_id == job.id, Estimate.workshop_id == p.workshop.id)
    )
    text = f"Repair {job.job_number}: {job.status.replace('_', ' ')}."
    if estimate and estimate.status == "approved":
        text += f" Approved estimate {estimate.total} {estimate.currency}."
    return Response(await synthesize(request.app.state.http, text), media_type="audio/wav")
