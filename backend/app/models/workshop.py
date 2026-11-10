from datetime import time
from enum import StrEnum
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import JSON, Boolean, CheckConstraint, Index, Integer, String, Time
from sqlalchemy import Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class WorkshopType(StrEnum):
    LAPTOP = "laptop"
    MOBILE = "mobile"
    AUTOMOBILE = "automobile"
    ELECTRONICS = "electronics"
    APPLIANCE = "appliance"
    GENERAL = "general"


class Workshop(
    UUIDPrimaryKeyMixin,
    TimestampMixin,
    Base,
):
    """
    Represents one repair workshop using MistriDesk.
    """

    __tablename__ = "workshops"

    working_days: Mapped[list[int]] = mapped_column(JSON, default=lambda: [0, 1, 2, 3, 4, 5])
    holidays: Mapped[list[str]] = mapped_column(JSON, default=list)
    breaks: Mapped[list[list[str]]] = mapped_column(JSON, default=list)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    __mapper_args__ = {"version_id_col": version}

    # Basic information
    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    workshop_type: Mapped[WorkshopType] = mapped_column(
        SQLEnum(
            WorkshopType,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
            native_enum=False,
            length=30,
        ),
        default=WorkshopType.LAPTOP,
        nullable=False,
    )

    # Contact information
    phone: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    email: Mapped[str | None] = mapped_column(
        String(254),
        nullable=True,
    )

    address: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    # Regional settings
    timezone: Mapped[str] = mapped_column(
        String(64),
        default="Asia/Kolkata",
        nullable=False,
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        default="INR",
        nullable=False,
    )

    # Working hours
    opening_time: Mapped[time] = mapped_column(
        Time,
        default=lambda: time(9, 0),
        nullable=False,
    )

    closing_time: Mapped[time] = mapped_column(
        Time,
        default=lambda: time(19, 0),
        nullable=False,
    )

    # Account status
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            "opening_time < closing_time",
            name="valid_workshop_hours",
        ),
        Index(
            "ix_workshops_active_type",
            "is_active",
            "workshop_type",
        ),
    )

    @validates("timezone")
    def validate_timezone(
        self,
        key: str,
        value: str,
    ) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Invalid IANA timezone: {value}") from exc

        return value

    @validates("currency")
    def validate_currency(
        self,
        key: str,
        value: str,
    ) -> str:
        value = value.upper()

        if len(value) != 3 or not value.isalpha():
            raise ValueError("Currency must be a 3-letter ISO code.")

        return value

    def __repr__(self) -> str:
        return f"<Workshop(id={self.id!r}, name={self.name!r}, type={self.workshop_type!r})>"
