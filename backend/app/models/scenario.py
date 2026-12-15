# ABOUTME: ORM models for scenarios and scenario results.
# ABOUTME: Maps to the scenarios and scenario_results database tables.

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class ScenarioModel(Base):
    __tablename__ = "scenarios"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[str] = mapped_column(String, nullable=False, default="medium")
    topology_override: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    faults: Mapped[dict] = mapped_column(JSON, nullable=False)
    ground_truth: Mapped[list] = mapped_column(ARRAY(String), nullable=False)


class ScenarioResultModel(Base):
    __tablename__ = "scenario_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scenario_id: Mapped[str] = mapped_column(String, nullable=False)
    top1_match: Mapped[bool] = mapped_column(Boolean, nullable=False)
    top3_match: Mapped[bool] = mapped_column(Boolean, nullable=False)
    mrr: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    time_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    candidates: Mapped[dict] = mapped_column(JSON, nullable=False)
    run_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default="now()"
    )
