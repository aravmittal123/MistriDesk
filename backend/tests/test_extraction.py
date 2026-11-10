from datetime import UTC, datetime, time
from decimal import Decimal

import httpx
import pytest
from fastapi import HTTPException
from pydantic import SecretStr, ValidationError

from app.core.config import get_settings
from app.schemas import ExtractInput, ExtractionDraft
from app.services.deadlines import normalize_deadline
from app.services.extraction import endpoint, extract_draft


class StubProvider:
    def __init__(self, data):
        self.data = data

    async def extract(self, transcript):
        return ExtractionDraft.model_validate(self.data)


@pytest.mark.parametrize(
    "transcript,data",
    [
        (
            "Ramesh ji ka Lenovo laptop, fan dead, 512GB SSD lagani hai, parts 3200 labour 400",
            {
                "customer_name": "Ramesh",
                "brand": "Lenovo",
                "device_type": "laptop",
                "issues": ["Fan not working"],
                "tasks": ["Install 512GB SSD"],
                "parts_total": "3200",
                "labour_total": "400",
            },
        ),
        (
            "Repair the fan on Mary's Dell laptop",
            {
                "customer_name": "Mary",
                "brand": "Dell",
                "issues": ["Fan fault"],
                "tasks": ["Repair fan"],
            },
        ),
        (
            "रमेश का लेनोवो लैपटॉप, पंखा खराब है",
            {"customer_name": "रमेश", "brand": "लेनोवो", "issues": ["पंखा खराब"], "tasks": []},
        ),
        (
            "Fan replacement and thermal paste and 512GB SSD",
            {"tasks": ["Fan replacement", "Thermal paste", "512GB SSD"]},
        ),
        (
            "Parts 3200 labour 400, actually parts 3000",
            {"parts_total": "3000", "labour_total": "400"},
        ),
        ("Customer Ram, sorry name Ramesh", {"customer_name": "Ramesh"}),
    ],
)
async def test_mocked_extraction_draft_is_reviewed(transcript, data):
    async with httpx.AsyncClient() as client:
        result = await extract_draft(client, transcript, provider=StubProvider(data))
    assert result["requires_confirmation"] is True
    assert result["fields"] == result["draft"]
    for key, expected in data.items():
        assert str(result["fields"][key]) == str(expected)
    assert "customer_phone" in result["missing_fields"]


@pytest.mark.parametrize("text", ["Ramesh Lenovo, Suresh Dell", "One Lenovo and one Dell laptop"])
async def test_multiple_jobs_are_not_merged(text):
    provider = StubProvider({"customer_name": "Ramesh", "brand": "Lenovo", "multiple_jobs": True})
    async with httpx.AsyncClient() as client:
        result = await extract_draft(client, text, provider=provider)
    assert result["fields"]["customer_name"] is None
    assert result["fields"]["brand"] is None
    assert any("separate" in f for f in result["review_flags"])
    assert result["deadline"]["normalized_at"] is None


@pytest.mark.parametrize("value", ["-1", "1000000000", "1e3", "1,200", True, 2.5, "NaN"])
def test_invalid_prices_rejected(value):
    with pytest.raises(ValidationError):
        ExtractionDraft(parts_total=value)


@pytest.mark.parametrize("value", ["+91 98765 43210", "9876543210", "020-12345678"])
def test_phone_is_preserved_without_invented_prefix(value):
    assert ExtractionDraft(customer_phone=value).customer_phone == value


@pytest.mark.parametrize("value", ["call me", "123", "+12-abc-3456789"])
def test_invalid_phones_rejected(value):
    with pytest.raises(ValidationError):
        ExtractionDraft(customer_phone=value)


@pytest.mark.parametrize("text", ["", " ", "x" * 12001])
def test_transcript_limits(text):
    with pytest.raises(ValidationError):
        ExtractInput(transcript=text)


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Aaj shaam 7 baje", "2026-11-06T19:00:00+05:30"),
        ("Kal dopahar 2 baje", "2026-11-07T14:00:00+05:30"),
        ("Monday 5 PM", "2026-11-09T17:00:00+05:30"),
        ("3 din mein 5 PM", "2026-11-09T17:00:00+05:30"),
    ],
)
def test_explicit_deadline(text, expected):
    result = normalize_deadline(text, datetime(2026, 11, 6, 5, tzinfo=UTC), "Asia/Kolkata")
    assert result["normalized_at"] == expected
    assert result["requires_confirmation"]


@pytest.mark.parametrize(
    "text", ["kal shaam", "Monday morning", "Parso tak", "Next week", "Friday 5 PM"]
)
def test_ambiguous_deadline_never_invents_time_or_date(text):
    result = normalize_deadline(text, datetime(2026, 11, 6, 5, tzinfo=UTC), "Asia/Kolkata")
    assert result["normalized_at"] is None
    assert result["ambiguity_reason"]


def test_deadline_timezone_hours_and_past():
    now = datetime(2026, 11, 6, 9, tzinfo=UTC)
    early = normalize_deadline("today 1 PM", now, "Asia/Kolkata", time(9), time(19))
    assert "past" in early["ambiguity_reason"]
    late = normalize_deadline("tomorrow 9 PM", now, "Asia/Kolkata", time(9), time(19))
    assert late["outside_working_hours"] is True
    assert "outside" in late["ambiguity_reason"]
    dst = normalize_deadline(
        "tomorrow 1 AM", datetime(2026, 10, 31, 12, tzinfo=UTC), "America/New_York"
    )
    assert dst["normalized_at"] is None


def test_model_url_base_and_complete_url():
    model = "gemini-3.5-flash"
    expected = (
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"
    )
    assert endpoint("https://generativelanguage.googleapis.com/v1beta", model) == expected
    assert endpoint(expected, model) == expected
    with pytest.raises(HTTPException):
        endpoint("https://example.test", "../invalid")


@pytest.mark.parametrize(
    "status,expected",
    [(401, 503), (403, 503), (404, 503), (429, 503), (500, 503), (504, 504), (400, 502)],
)
async def test_provider_failures_are_safe(monkeypatch, status, expected):
    settings = get_settings()
    monkeypatch.setattr(settings, "EXTRACTION_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "EXTRACTION_API_KEY", SecretStr("secret-test-key"))
    monkeypatch.setattr(settings, "EXTRACTION_MODEL", "gemini-3.5-flash")
    monkeypatch.setattr(settings, "EXTRACTION_URL", "https://example.test/v1beta")
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(status))
    ) as client:
        with pytest.raises(HTTPException) as error:
            await extract_draft(client, "customer repair")
    assert error.value.status_code == expected
    assert "secret-test-key" not in error.value.detail


def test_decimal_and_unknown_fields():
    assert ExtractionDraft(parts_total=Decimal("123.45")).parts_total == Decimal("123.45")
    with pytest.raises(ValidationError):
        ExtractionDraft.model_validate({"brand": "Dell", "untrusted_action": "delete"})


def test_invalid_duration_and_unicode_deadlines():
    for value in [0, -1, 525601]:
        with pytest.raises(ValidationError):
            ExtractionDraft(estimated_minutes=value)
    result = normalize_deadline("कल शाम ७ बजे", datetime(2026, 11, 6, 5, tzinfo=UTC), "Asia/Kolkata")
    assert result["normalized_at"] == "2026-11-07T19:00:00+05:30"
    closed = normalize_deadline(
        "tomorrow 2 PM",
        datetime(2026, 11, 6, 5, tzinfo=UTC),
        "Asia/Kolkata",
        time(9),
        time(19),
        [0, 1, 2, 3, 4],
        [],
    )
    assert closed["outside_working_hours"]
    assert (
        normalize_deadline(
            "today 5 PM or 7 PM", datetime(2026, 11, 6, 5, tzinfo=UTC), "Asia/Kolkata"
        )["normalized_at"]
        is None
    )
    assert (
        normalize_deadline(
            "today or tomorrow 5 PM", datetime(2026, 11, 6, 5, tzinfo=UTC), "Asia/Kolkata"
        )["normalized_at"]
        is None
    )


async def test_multiple_job_marker_prevents_silent_merge():
    async with httpx.AsyncClient() as client:
        result = await extract_draft(
            client, "Two laptops need repair", provider=StubProvider({"brand": "Dell"})
        )
    assert result["fields"]["brand"] is None
    assert result["fields"]["multiple_jobs"] is True


async def test_retry_only_one_explicit_503(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "EXTRACTION_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "EXTRACTION_API_KEY", SecretStr("test-key"))
    monkeypatch.setattr(settings, "EXTRACTION_MODEL", "gemini-3.5-flash")
    monkeypatch.setattr(settings, "EXTRACTION_URL", "https://example.test/v1beta")
    attempts = []

    def handler(request):
        attempts.append(request)
        return httpx.Response(503)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(HTTPException) as error:
            await extract_draft(client, "Repair fan")
    assert error.value.status_code == 503
    assert len(attempts) == 2


async def test_extraction_timeout_is_not_retried(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "EXTRACTION_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "EXTRACTION_API_KEY", SecretStr("test-key"))
    monkeypatch.setattr(settings, "EXTRACTION_MODEL", "gemini-3.5-flash")
    monkeypatch.setattr(settings, "EXTRACTION_URL", "https://example.test/v1beta")
    attempts = []

    def handler(request):
        attempts.append(request)
        raise httpx.ReadTimeout("test")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(HTTPException) as error:
            await extract_draft(client, "Repair fan")
    assert error.value.status_code == 504
    assert len(attempts) == 1


def test_authenticated_endpoint_only_returns_draft(client, monkeypatch):
    from conftest import register

    from app.services import extraction

    fake = StubProvider({"customer_name": "Ramesh", "brand": "Lenovo", "parts_total": "3200"})
    monkeypatch.setattr(extraction, "get_extraction_provider", lambda _: fake)
    assert (
        client.post("/api/v1/voice/extract", json={"transcript": "Ramesh Lenovo"}).status_code
        == 401
    )
    register(client)
    result = client.post("/api/v1/voice/extract", json={"transcript": "Ramesh Lenovo"})
    assert result.status_code == 200
    assert result.json()["fields"]["parts_total"] == "3200"
    assert result.json()["requires_confirmation"]
    assert client.get("/api/v1/jobs").json() == []
    client.headers.pop("X-CSRF-Token")
    assert (
        client.post("/api/v1/voice/extract", json={"transcript": "Ramesh Lenovo"}).status_code
        == 403
    )
