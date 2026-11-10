import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import get_db
from app.models.records import Membership, RateBucket, Session, User
from app.models.workshop import Workshop

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


def utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def verify_password(stored: str, password: str) -> bool:
    try:
        return hasher.verify(stored, password)
    except VerificationError:
        return False


async def rate_limit(db: AsyncSession, key: str, limit: int, seconds: int = 60) -> None:
    """Persistent atomic counters also bound requests across app processes."""
    now = datetime.now(UTC)
    identity = digest(key)
    await db.execute(delete(RateBucket).where(RateBucket.expires_at <= now))
    result = await db.execute(
        update(RateBucket)
        .where(RateBucket.key == identity)
        .values(count=RateBucket.count + 1)
        .returning(RateBucket.count)
    )
    count = result.scalar_one_or_none()
    if count is None:
        try:
            async with db.begin_nested():
                db.add(
                    RateBucket(key=identity, count=1, expires_at=now + timedelta(seconds=seconds))
                )
                await db.flush()
            count = 1
        except IntegrityError:
            count = (
                await db.execute(
                    update(RateBucket)
                    .where(RateBucket.key == identity)
                    .values(count=RateBucket.count + 1)
                    .returning(RateBucket.count)
                )
            ).scalar_one()
    await db.commit()
    if count > limit:
        raise HTTPException(
            429, "Too many requests; try again later", headers={"Retry-After": str(seconds)}
        )


def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin and origin not in get_settings().CORS_ORIGINS:
        raise HTTPException(403, "Origin is not allowed")


@dataclass
class Principal:
    user: User
    workshop: Workshop
    membership: Membership
    session: Session


async def principal(request: Request, db: AsyncSession = Depends(get_db)) -> Principal:
    settings = get_settings()
    raw = request.cookies.get(settings.SESSION_COOKIE_NAME, "")
    session = await db.scalar(select(Session).where(Session.token_hash == digest(raw)))
    if not raw or not session or utc(session.expires_at) <= datetime.now(UTC):
        raise HTTPException(401, "Sign in required")
    user = await db.get(User, session.user_id)
    workshop = await db.get(Workshop, session.workshop_id)
    member = await db.scalar(
        select(Membership).where(
            Membership.user_id == session.user_id,
            Membership.workshop_id == session.workshop_id,
            Membership.is_active.is_(True),
        )
    )
    if not user or not user.is_active or not workshop or not workshop.is_active or not member:
        raise HTTPException(401, "Session is no longer authorized")
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        check_origin(request)
        token = request.headers.get("x-csrf-token", "")
        if not token or not secrets.compare_digest(digest(token), session.csrf_hash):
            raise HTTPException(403, "Invalid CSRF token; refresh and retry")
    return Principal(user, workshop, member, session)


def require_role(p: Principal, *roles: str) -> None:
    if p.membership.role not in roles:
        raise HTTPException(403, "Your workshop role does not permit this action")


async def issue_session(
    db: AsyncSession, user: User, workshop: Workshop, request: Request, response: Response
) -> str:
    settings = get_settings()
    old = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if old:
        await db.execute(delete(Session).where(Session.token_hash == digest(old)))
    token, csrf = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    db.add(
        Session(
            user_id=user.id,
            workshop_id=workshop.id,
            token_hash=digest(token),
            csrf_hash=digest(csrf),
            expires_at=datetime.now(UTC) + timedelta(seconds=settings.SESSION_TTL_SECONDS),
        )
    )
    await db.commit()
    response.set_cookie(
        settings.SESSION_COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.SESSION_TTL_SECONDS,
        path="/",
    )
    response.set_cookie(
        "mistridesk_csrf",
        csrf,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.SESSION_TTL_SECONDS,
        path="/",
    )
    return csrf
