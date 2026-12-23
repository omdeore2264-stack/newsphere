import json
from datetime import date
from pathlib import Path

from backend.database import SessionLocal
from backend.models.historical_event import HistoricalEvent


DATA_FILE = Path(__file__).parent / "data" / "historical_events.json"


def load_events():
    if not DATA_FILE.exists():
        raise FileNotFoundError(f"Data file not found: {DATA_FILE}")

    with DATA_FILE.open("r", encoding="utf-8-sig") as file:
        events = json.load(file)

    if not isinstance(events, list):
        raise ValueError("Historical events data must be a JSON list")

    db = SessionLocal()
    inserted = 0
    updated = 0
    skipped = 0

    try:
        for item in events:
            required = [
                "title", "slug", "event_date",
                "year", "summary", "category", "sources"
            ]

            if not isinstance(item, dict) or any(
                not item.get(key) for key in required
            ):
                skipped += 1
                continue

            event_date = date.fromisoformat(item["event_date"])

            if event_date.year != int(item["year"]):
                skipped += 1
                continue

            if not 1900 <= event_date.year <= 2026:
                skipped += 1
                continue

            sources = item["sources"]

            if not isinstance(sources, list) or not sources:
                skipped += 1
                continue

            status = item.get("verification_status", "unverified")

            if status not in ("verified", "unverified", "needs_review"):
                skipped += 1
                continue

            if status == "verified" and not all(
                isinstance(source, dict)
                and source.get("title")
                and source.get("url")
                for source in sources
            ):
                skipped += 1
                continue

            values = {
                "title": item["title"],
                "slug": item["slug"],
                "event_date": event_date,
                "end_date": (
                    date.fromisoformat(item["end_date"])
                    if item.get("end_date") else None
                ),
                "year": int(item["year"]),
                "summary": item["summary"],
                "description": item.get("description"),
                "significance": item.get("significance"),
                "category": item["category"],
                "tags": item.get("tags", []),
                "location": item.get("location"),
                "country": item.get("country"),
                "image_url": item.get("image_url"),
                "sources": sources,
                "verification_status": status
            }

            existing = db.query(HistoricalEvent).filter_by(
                slug=item["slug"]
            ).first()

            if existing:
                for key, value in values.items():
                    setattr(existing, key, value)
                updated += 1
            else:
                db.add(HistoricalEvent(**values))
                inserted += 1

        db.commit()

        print("Historical data import complete.")
        print(f"Inserted: {inserted}")
        print(f"Updated: {updated}")
        print(f"Skipped: {skipped}")

    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    load_events()

