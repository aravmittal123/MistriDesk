from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Money = Annotated[Decimal, Field(ge=0, le=999999999, max_digits=12, decimal_places=2)]
Minutes = Annotated[int, Field(ge=0, le=525600)]
Role = Literal["owner", "manager", "technician"]
Status = Literal[
    "new",
    "diagnosing",
    "waiting_for_approval",
    "waiting_for_parts",
    "ready_to_start",
    "in_progress",
    "ready_for_pickup",
    "completed",
    "cancelled",
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Login(Input):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=1, max_length=128)
    workshop_id: UUID | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.lower()


class Register(Login):
    password: str = Field(min_length=12, max_length=128)
    display_name: str = Field(min_length=1, max_length=150)
    workshop_name: str = Field(min_length=1, max_length=150)


class MemberInput(Input):
    email: str = Field(min_length=3, max_length=254)
    role: Role


class SelectWorkshop(Input):
    workshop_id: UUID


class Version(Input):
    version: int = Field(ge=1)


class Preferences(Input):
    defaultRepairDurationMinutes: int = Field(default=60, ge=1, le=1440)
    defaultReminderWindowMinutes: Literal[15, 30, 60] = 30
    allowManualPriorityOverride: bool = True
    jobStartAlertsEnabled: bool = True
    partsRemindersEnabled: bool = True
    completionRemindersEnabled: bool = True


class WorkshopUpdate(Version):
    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=500)
    timezone: str = "Asia/Kolkata"
    opening_time: time = time(9)
    closing_time: time = time(19)
    working_days: list[Annotated[int, Field(ge=0, le=6)]] = Field(min_length=1, max_length=7)
    holidays: list[date] = Field(default_factory=list, max_length=366)
    breaks: list[tuple[time, time]] = Field(default_factory=list, max_length=10)
    preferences: Preferences = Field(default_factory=Preferences)

    @model_validator(mode="after")
    def calendar(self):
        try:
            ZoneInfo(self.timezone)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("Invalid IANA timezone") from exc
        if self.opening_time >= self.closing_time:
            raise ValueError("Closing time must follow opening time")
        previous_end = self.opening_time
        for start, end in sorted(self.breaks):
            if start < previous_end or start >= end or end > self.closing_time:
                raise ValueError("Breaks must be non-overlapping and within working hours")
            previous_end = end
        return self


class CustomerInput(Input):
    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    email: str | None = Field(default=None, max_length=254)
    address: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=3000)


class DeviceInput(Input):
    customer_id: UUID
    device_type: str = Field(min_length=1, max_length=50)
    brand: str = Field(min_length=1, max_length=100)
    model: str | None = Field(default=None, max_length=150)
    serial_number: str | None = Field(default=None, max_length=150)
    reported_problem: str = Field(default="", max_length=3000)


class TechnicianInput(Input):
    name: str = Field(min_length=1, max_length=150)
    user_id: UUID | None = None
    active: bool = True
    skills: list[Annotated[str, Field(max_length=100)]] = Field(default_factory=list, max_length=30)


class TaskInput(Input):
    description: str = Field(min_length=1, max_length=500)
    completed: bool = False
    estimated_minutes: Minutes | None = None


class ItemInput(Input):
    description: str = Field(min_length=1, max_length=300)
    category: Literal["part", "labour"]
    quantity: Decimal = Field(gt=0, le=9999, max_digits=7, decimal_places=3)
    unit_price: Money


class JobFields(Input):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    technician_id: UUID | None = None
    status: Status = "new"
    priority: Literal["Critical", "High", "Medium", "Low"] | None = None
    priority_reason: str | None = Field(default=None, max_length=500)
    promised_at: datetime | None = None
    estimated_minutes: Minutes | None = None
    remaining_minutes: Minutes | None = None
    parts_available: bool = True
    approval_required: bool = False
    notes: str | None = Field(default=None, max_length=5000)
    tasks: list[TaskInput] = Field(default_factory=list, max_length=100)

    @field_validator("promised_at")
    @classmethod
    def aware_deadline(cls, value):
        if value is not None and value.tzinfo is None:
            raise ValueError("Deadline must include timezone offset")
        return value

    @model_validator(mode="after")
    def override_reason(self):
        if self.priority and not self.priority_reason:
            raise ValueError("Manual priority requires an explanation")
        return self


class JobCreate(JobFields):
    customer_id: UUID | None = None
    device_id: UUID | None = None
    customer: CustomerInput | None = None
    device_type: str = Field(default="Laptop", max_length=50)
    brand: str = Field(default="", max_length=100)
    model: str | None = Field(default=None, max_length=150)
    items: list[ItemInput] = Field(default_factory=list, max_length=100)
    source: Literal["manual", "voice"] = "manual"
    confirmed: Literal[True]


class CustomerChange(Input):
    name: str = Field(min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=30)


class DeviceChange(Input):
    brand: str = Field(min_length=1, max_length=100)
    model: str | None = Field(default=None, max_length=150)


class JobUpdate(JobFields, Version):
    customer_change: CustomerChange | None = None
    device_change: DeviceChange | None = None
    estimate_change: "EstimateUpdate | None" = None


class EstimateUpdate(Version):
    items: list[ItemInput] = Field(max_length=100)
    discount: Money = Decimal(0)
    tax: Money = Decimal(0)


class EstimateRespond(Version):
    decision: Literal["approved", "changes_requested"]
    note: str = Field(default="", max_length=1000)


class ReminderUpdate(Input):
    status: Literal["dismissed", "snoozed", "delivered"]
    snooze_minutes: int = Field(default=30, ge=1, le=10080)


class ExtractInput(Input):
    transcript: str = Field(min_length=1, max_length=12000)


class ExtractionDraft(Input):
    customer_name: str | None = Field(default=None, max_length=150)
    customer_phone: str | None = Field(default=None, max_length=30)
    device_type: str | None = Field(default=None, max_length=50)
    brand: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=150)
    issues: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=50)
    tasks: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=50)
    parts_total: Money | None = None
    labour_total: Money | None = None
    estimated_minutes: Annotated[int, Field(gt=0, le=525600, strict=True)] | None = None
    delivery_time_text: str | None = Field(default=None, max_length=300)
    multiple_jobs: Annotated[bool, Field(strict=True)] = False
    review_flags: list[Annotated[str, Field(max_length=300)]] = Field(
        default_factory=list, max_length=20
    )

    @field_validator("customer_phone")
    @classmethod
    def validate_phone(cls, value):
        if value is None:
            return value
        import re

        if (
            not re.fullmatch(r"\+?[0-9() -]+", value)
            or not 7 <= len(re.sub(r"\D", "", value)) <= 15
        ):
            raise ValueError("Invalid phone number")
        return value

    @field_validator("parts_total", "labour_total", mode="before")
    @classmethod
    def validate_money(cls, value):
        import re

        if value is not None and (
            isinstance(value, (bool, float)) or not re.fullmatch(r"\d+(?:\.\d{1,2})?", str(value))
        ):
            raise ValueError("Invalid monetary representation")
        return value


class SpeechInput(Input):
    confirmed: Literal[True]
