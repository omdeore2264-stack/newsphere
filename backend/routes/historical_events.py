from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.dependencies import get_db
from backend.models.historical_event import HistoricalEvent


router = APIRouter(
    prefix="/historical-events",
    tags=["Historical Events"]
)


def event_list_item(event):
    return {
        "id": event.id,
        "title": event.title,
        "slug": event.slug,
        "event_date": event.event_date.isoformat(),
        "year": event.year,
        "summary": event.summary,
        "category": event.category,
        "location": event.location,
        "country": event.country,
        "image_url": event.image_url,
        "verification_status": event.verification_status
    }


@router.get("/years")
def get_available_years(
    db: Session = Depends(get_db)
):
    years = (
        db.query(HistoricalEvent.year)
        .filter(
            HistoricalEvent.year >= 1900,
            HistoricalEvent.year <= 2026
        )
        .distinct()
        .order_by(HistoricalEvent.year.asc())
        .all()
    )

    return {
        "start_year": 1900,
        "end_year": 2026,
        "available_years": [item[0] for item in years]
    }


@router.get("/events")
def get_historical_events(
    year: Optional[int] = Query(default=None, ge=1900, le=2026),
    category: Optional[str] = Query(default=None, max_length=100),
    search: Optional[str] = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db)
):
    query = db.query(HistoricalEvent).filter(
        HistoricalEvent.year >= 1900,
        HistoricalEvent.year <= 2026
    )

    if year is not None:
        query = query.filter(HistoricalEvent.year == year)

    if category:
        query = query.filter(
            HistoricalEvent.category.ilike(f"%{category}%")
        )

    if search:
        term = f"%{search}%"
        query = query.filter(
            HistoricalEvent.title.ilike(term)
            | HistoricalEvent.summary.ilike(term)
            | HistoricalEvent.description.ilike(term)
        )

    total = query.count()

    events = (
        query.order_by(
            HistoricalEvent.event_date.asc(),
            HistoricalEvent.id.asc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "events": [event_list_item(event) for event in events]
    }


@router.get("/events/{event_id}")
def get_historical_event(
    event_id: int,
    db: Session = Depends(get_db)
):
    event = (
        db.query(HistoricalEvent)
        .filter(HistoricalEvent.id == event_id)
        .first()
    )

    if not event:
        raise HTTPException(
            status_code=404,
            detail="Historical event not found"
        )

    result = event_list_item(event)

    result.update({
        "end_date": (
            event.end_date.isoformat()
            if event.end_date else None
        ),
        "description": event.description,
        "significance": event.significance,
        "tags": event.tags or [],
        "sources": event.sources or []
    })

    return result
