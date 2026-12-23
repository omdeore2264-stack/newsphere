from datetime import datetime, timezone

from sqlalchemy import (
    Column, Integer, String, Text, Date, DateTime, JSON, Index
)

from backend.database import Base


class HistoricalEvent(Base):
    __tablename__ = "historical_events"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(500), nullable=False, index=True)
    slug = Column(String(550), unique=True, nullable=False, index=True)

    event_date = Column(Date, nullable=False, index=True)
    end_date = Column(Date, nullable=True)
    year = Column(Integer, nullable=False, index=True)

    summary = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    significance = Column(Text, nullable=True)

    category = Column(String(100), nullable=False, index=True)
    tags = Column(JSON, nullable=True)

    location = Column(String(300), nullable=True)
    country = Column(String(150), nullable=True)

    image_url = Column(Text, nullable=True)

    sources = Column(JSON, nullable=False, default=list)
    verification_status = Column(
        String(50), nullable=False, default="unverified"
    )

    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    __table_args__ = (
        Index("ix_historical_events_year_category", "year", "category"),
    )
