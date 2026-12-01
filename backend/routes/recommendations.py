from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.dependencies import get_db, get_current_user
from backend.models.user import User
from backend.models.user_preference import UserPreference
from backend.routes.news import get_cached_news
from backend.services.recommendation_service import recommend_news

router = APIRouter(prefix="/recommendations", tags=["Personalized News"])


@router.get("/feed")
def get_personalized_feed(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    rows = db.query(UserPreference).filter(
        UserPreference.user_id == current_user.id
    ).all()

    categories = [row.category for row in rows]

    if not categories:
        return {
            "message": "Please select your interests first",
            "categories": [],
            "total": 0,
            "articles": []
        }

    all_articles = []

    for category in categories:
        all_articles.extend(get_cached_news(category, db))

    unique_articles = {
        article["url"]: article
        for article in all_articles
        if article.get("url")
    }

    recommended = recommend_news(
        list(unique_articles.values()),
        categories
    )

    return {
        "message": "Personalized news feed generated",
        "categories": categories,
        "total": len(recommended),
        "articles": recommended
    }

