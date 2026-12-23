
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import date, timedelta
import traceback

from backend.dependencies import get_db, get_current_user
from backend.models.user import User
from backend.models.article import Article
from backend.models.story import Story
from backend.models.story_article import StoryArticle
from backend.services.time_machine_ai_service import analyze_story_changes

router = APIRouter(
    prefix="/time-machine",
    tags=["News Time Machine"]
)


@router.get("/stories")
def get_time_machine_stories(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    stories = (
        db.query(Story)
        .join(StoryArticle, Story.id == StoryArticle.story_id)
        .join(Article, Article.id == StoryArticle.article_id)
        .filter(Article.published_at.isnot(None))
        .group_by(Story.id)
        .order_by(Story.updated_at.desc(), Story.id.desc())
        .limit(limit)
        .all()
    )

    results = []

    for story in stories:
        article_count = (
            db.query(Article)
            .join(StoryArticle, Article.id == StoryArticle.article_id)
            .filter(
                StoryArticle.story_id == story.id,
                Article.published_at.isnot(None)
            )
            .count()
        )

        results.append({
            "id": story.id,
            "headline": story.headline,
            "summary": story.summary,
            "category": story.category,
            "article_count": article_count
        })

    return {
        "total": len(results),
        "stories": results
    }


@router.get("/stories/{story_id}/timeline")
def get_story_timeline(
    story_id: int,
    start_date: date = None,
    end_date: date = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    story = db.query(Story).filter(
        Story.id == story_id
    ).first()

    if not story:
        raise HTTPException(
            status_code=404,
            detail="Story not found"
        )

    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be after end date"
        )

    query = (
        db.query(Article, StoryArticle.match_score)
        .join(StoryArticle, Article.id == StoryArticle.article_id)
        .filter(
            StoryArticle.story_id == story_id,
            Article.published_at.isnot(None)
        )
    )

    if start_date:
        query = query.filter(
            Article.published_at >= start_date
        )

    if end_date:
        query = query.filter(
            Article.published_at < end_date + timedelta(days=1)
        )

    articles = (
        query.order_by(
            Article.published_at.asc(),
            Article.id.asc()
        ).all()
    )

    timeline = []

    for article, match_score in articles:
        timeline.append({
            "article_id": article.id,
            "title": article.title,
            "description": article.description,
            "source": article.source,
            "url": article.url,
            "image_url": article.image_url,
            "published_at": article.published_at.isoformat(),
            "match_score": match_score
        })

    return {
        "story_id": story.id,
        "headline": story.headline,
        "summary": story.summary,
        "category": story.category,
        "total_articles": len(timeline),
        "timeline": timeline
    }


def comparison_window(rows, first_id=None, last_id=None):
    """Use inclusive article boundaries, including reports with equal timestamps."""
    positions = {row.id: index for index, row in enumerate(rows)}
    start = 0 if first_id is None else positions.get(first_id)
    end = len(rows)-1 if last_id is None else positions.get(last_id)
    if start is None or end is None:
        raise HTTPException(status_code=400, detail="Report not found in this story. Refresh the timeline.")
    if start >= end:
        raise HTTPException(status_code=400, detail="Choose two different reports in chronological order.")
    window = rows[start:end+1]
    if len(window) <= 8:
        return window, len(window)
    # Preserve both endpoints and six reports spaced through the interval.
    return [window[round(i*(len(window)-1)/7)] for i in range(8)], len(window)


@router.post("/stories/{story_id}/what-changed")
def what_changed(
    story_id: int,
    first_id: int = None,
    last_id: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    story = db.query(Story).filter(
        Story.id == story_id
    ).first()

    if not story:
        raise HTTPException(
            status_code=404,
            detail="Story not found"
        )

    rows = (
        db.query(Article)
        .join(StoryArticle, Article.id == StoryArticle.article_id)
        .filter(
            StoryArticle.story_id == story_id,
            Article.published_at.isnot(None)
        )
        .order_by(
            Article.published_at.asc(),
            Article.id.asc()
        )
        .all()
    )

    if len(rows) < 2:
        raise HTTPException(
            status_code=400,
            detail="At least two dated reports are required."
        )

    selected_rows, window_count = comparison_window(rows, first_id, last_id)

    articles = [
        {
            "title": article.title,
            "description": article.description,
            "source": article.source,
            "published_at": article.published_at.isoformat()
        }
        for article in selected_rows
    ]

    try:
        comparison = analyze_story_changes(
            selected_rows[0].title or "Selected reports",
            articles
        )

        return {
            "story_id": story.id,
            "headline": story.headline,
            "window_count": window_count,
            "report_ids": [article.id for article in selected_rows],
            "reports_compared": len(articles),
            "first_report_date": articles[0]["published_at"],
            "latest_report_date": articles[-1]["published_at"],
            "comparison": comparison,
            "disclaimer": (
                "This AI comparison uses only stored article titles, "
                "descriptions and publication dates. It is not "
                "independent fact verification."
            )
        }

    except ValueError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error)
        )

    except Exception:
        traceback.print_exc()
        raise HTTPException(
            status_code=502,
            detail="Story comparison failed. Check backend terminal."
        )
