# ABOUTME: ORM models for alarms and alarm storms.
# ABOUTME: Maps to the alarms and alarm_storms database tables.

from datetime import datetime

from sqlalchemy import Boolean, DateTime, String, Text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class AlarmModel(Base):
    __tablename__ = "alarms"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    device_id: Mapped[str] = mapped_column(String, nullable=False)
    alarm_type: Mapped[str] = mapped_column(String, nullable=False)
    severity: Mapped[str] = mapped_column(String, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cleared: Mapped[bool] = mapped_column(Boolean, default=False)
    description: Mapped[str] = mapped_column(Text, default="")


class AlarmStormModel(Base):
    __tablename__ = "alarm_storms"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    alarm_ids: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False)
    device_ids: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
