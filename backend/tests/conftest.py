import asyncio
import os

os.environ["ENVIRONMENT"] = "testing"
os.environ["GNANI_API_KEY"] = ""
os.environ["EXTRACTION_PROVIDER"] = "disabled"
os.environ["TRUSTED_HOSTS"] = '["testserver","localhost","127.0.0.1"]'
os.environ["CORS_ORIGINS"] = '["http://localhost:5173","http://127.0.0.1:5173"]'
os.environ["COOKIE_SECURE"] = "false"
os.environ["ALLOW_REGISTRATION"] = "true"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db.base import Base
from app.db.session import get_db
from app.main import create_app


@pytest.fixture
def client(tmp_path):
    engine = create_async_engine("sqlite+aiosqlite:///" + (tmp_path / "test.db").as_posix())

    @event.listens_for(engine.sync_engine, "connect")
    def foreign_keys(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def setup():
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    asyncio.run(setup())

    async def db_override():
        async with sessions() as db:
            yield db

    app = create_app()
    app.dependency_overrides[get_db] = db_override
    with TestClient(app) as test_client:
        test_client.db_sessions = sessions
        yield test_client
    asyncio.run(engine.dispose())


def register(client, email="owner@example.test"):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "correct workshop horse 42",
            "display_name": "Workshop owner",
            "workshop_name": "Repair workshop",
        },
    )
    assert response.status_code == 201, response.text
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return response.json()


def job_payload(**overrides):
    return {
        "confirmed": True,
        "customer": {"name": "Customer"},
        "brand": "Lenovo",
        "title": "Fan repair",
        "description": "Fan not working",
        "remaining_minutes": 60,
        "estimated_minutes": 60,
        "promised_at": "2026-11-10T19:00:00+05:30",
        "items": [
            {"description": "Parts", "category": "part", "quantity": "1.5", "unit_price": "10.01"}
        ],
        **overrides,
    }


def create_job(client, **overrides):
    response = client.post("/api/v1/jobs", json=job_payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def patch_job(job, **changes):
    keys = [
        "version",
        "title",
        "description",
        "technician_id",
        "status",
        "priority",
        "priority_reason",
        "promised_at",
        "estimated_minutes",
        "remaining_minutes",
        "parts_available",
        "approval_required",
        "notes",
    ]
    return {**{k: job[k] for k in keys}, "tasks": [], **changes}
