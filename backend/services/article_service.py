from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

from backend.models.article import Article
from backend.models.category import Category


def save_articles_to_db(articles: list[dict], db: Session):
    categories = {
        item.name.strip().casefold(): item.id
        for item in db.query(Category).all()
    }

    saved = 0
    skipped = 0

    for item in articles:
        if not isinstance(item, dict):
            skipped += 1
            continue

        url = str(item.get("url") or "").strip()
        title = str(item.get("title") or "").strip()

        if not url or not title:
            skipped += 1
            continue

        raw = item.get("published_at")
        try:
            published_at = parsedate_to_datetime(raw) if raw else None
        except (TypeError, ValueError, OverflowError):
            try:
                published_at = datetime.fromisoformat(str(raw).replace("Z","+00:00"))
            except ValueError:
                published_at = None
        if published_at and published_at.tzinfo:
            published_at = published_at.astimezone(timezone.utc).replace(tzinfo=None)
        existing = db.query(Article).filter(Article.url == url).first()
        if existing:
            if existing.published_at is None and published_at:
                existing.published_at = published_at
            skipped += 1
            continue
        category_name = str(item.get("category") or "").strip().casefold()
        category_id = categories.get(category_name)

        article_content = item.get("content")
        if not isinstance(article_content, str):
            article_content = None

        article = Article(
            title=title[:500],
            description=item.get("description"),
            content=article_content,
            url=url,
            image_url=item.get("image_url"),
            source=item.get("source"),
            category_id=category_id,
            published_at=published_at
        )

        try:
            with db.begin_nested():
                db.add(article)
                db.flush()

            saved += 1

        except IntegrityError:
            skipped += 1

    db.commit()
    from backend.services.live_stories import sync_recent
    try:
        sync_recent(db)
    except Exception:
        db.rollback()
        import logging
        logging.getLogger(__name__).exception("News saved; story linking failed")

    return {
        "saved": saved,
        "skipped": skipped
    }

def get_articles_from_db(db: Session, category: str | None = None):
    query = (
        db.query(Article, Category.name)
        .outerjoin(Category, Article.category_id == Category.id)
    )

    if category:
        from sqlalchemy import func
        query = query.filter(
            func.lower(Category.name) == category.strip().casefold()
        )

    rows = (
        query
        .order_by(Article.published_at.desc(), Article.id.desc())
        .limit(200)
        .all()
    )

    articles = []

    for article, category_name in rows:
        articles.append({
            "title": article.title,
            "description": article.description or "",
            "url": article.url,
            "image_url": article.image_url,
            "source": article.source,
            "category": category_name or "",
            "published_at": (
                article.published_at.isoformat()
                if article.published_at else ""
            )
        })

    return articles
