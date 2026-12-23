
import time
from threading import Lock

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.dependencies import get_db
from backend.services.rss_service import fetch_news, RSS_FEEDS
from backend.services.regional import LOCAL, TOPICS
from backend.services.search_service import search_articles
from backend.services.article_service import (
    save_articles_to_db,
    get_articles_from_db
)

router = APIRouter(prefix="/news", tags=["News"])

CACHE_TTL = 300
news_cache = {}
cache_lock = Lock()


# ==========================================
# NEWS CACHE
# ==========================================

def get_cached_news(category=None, db: Session | None = None):

    key = (category or "").strip().casefold()
    now = time.monotonic()

    with cache_lock:
        cached = news_cache.get(key)

        if cached and now - cached["time"] < (CACHE_TTL if cached["articles"] else 25):
            return cached["articles"]

    articles = fetch_news(category)

    if articles and db:
        try:
            # Persist new categories only as needed by incoming reports.
            from backend.models.category import Category
            from sqlalchemy.exc import IntegrityError
            names = {a.get('category') for a in articles}.intersection(LOCAL+TOPICS)
            for name in sorted(names):
                if not db.query(Category.id).filter(Category.slug==name.lower()).first() and not db.query(Category.id).filter(Category.name==name).first():
                    try:
                        with db.begin_nested():
                            db.add(Category(name=name,slug=name.lower()))
                            db.flush()
                    except IntegrityError:
                        pass
            result = save_articles_to_db(articles, db)
            print("ARTICLE DATABASE:", result)

        except Exception as error:
            db.rollback()
            print("ARTICLE SAVE ERROR:", error)

    if not articles and db and key not in {c.lower() for c in LOCAL+TOPICS}:
        try:
            articles = get_articles_from_db(db, category)
            print("NEWS DATABASE FALLBACK:", len(articles))

        except Exception as error:
            db.rollback()
            print("NEWS DATABASE ERROR:", error)
            articles = []

    with cache_lock:
        news_cache[key] = {
            "time": time.monotonic(),
            "articles": articles
        }

    return articles


# ==========================================
# NEWS SOURCES API
# ==========================================

@router.get("/sources")
def get_news_sources():

    publishers = {}

    for category, source, url in RSS_FEEDS:

        if source.startswith("BBC "):
            publisher = "BBC"

        elif source.startswith("NDTV "):
            publisher = "NDTV"

        else:
            publisher = source

        if publisher not in publishers:
            publishers[publisher] = {
                "name": publisher,
                "feeds": []
            }

        publishers[publisher]["feeds"].append({
            "name": source,
            "category": category,
            "url": url,
            "status": "configured"
        })

    publisher_list = list(publishers.values())

    return {
        "total_publishers": len(publisher_list),
        "total_feeds": len(RSS_FEEDS),
        "publishers": publisher_list
    }


# ==========================================
# GET ALL NEWS
# ==========================================

@router.get("/")
def get_news(
    category: str | None = Query(default=None),
    db: Session = Depends(get_db)
):
    try:
        articles = get_cached_news(category, db)

        return {
            "total": len(articles),
            "category": category or "All",
            "articles": articles
        }

    except Exception as error:
        print("NEWS FETCH ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Unable to fetch news"
        )


# ==========================================
# NEWS CATEGORIES
# ==========================================

@router.get("/categories")
def get_categories():

    return [
        "Technology",
        "Business",
        "Sports",
        "Science",
        "World",
        "India", *LOCAL, *TOPICS
    ]


# ==========================================
# SEARCH NEWS
# ==========================================

@router.get("/search")
def search_news(
    q: str = Query(min_length=2, max_length=100),
    category: str | None = Query(default=None),
    db: Session = Depends(get_db)
):
    try:
        articles = get_cached_news(category, db)

        results = search_articles(articles, q, category)

        return {
            "query": q,
            "category": category or "All",
            "total": len(results),
            "articles": results
        }

    except Exception as error:
        print("NEWS SEARCH ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Unable to search news"
        )
