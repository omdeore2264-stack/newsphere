import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.dependencies import get_db, get_current_user, get_admin_user
from backend.models.user import User
from backend.services.story_analysis_service import analyze_story
from backend.models.article import Article
from backend.models.story import Story
from backend.models.story_article import StoryArticle
from backend.models.category import Category
from backend.services.story_clustering_service import (
    group_articles_with_scores
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/storyscope", tags=["StoryScope"])


def article_data(article, match_score=None):
    return {
        "id": article.id,
        "title": article.title,
        "description": article.description,
        "url": article.url,
        "image_url": article.image_url,
        "source": article.source,
        "category_id": article.category_id,
        "published_at": (
            article.published_at.isoformat()
            if article.published_at else None
        ),
        "match_score": match_score
    }


@router.post("/sync")
def sync_stories(
    limit: int = Query(default=300, ge=20, le=500),
    threshold: float = Query(default=0.40, ge=0.1, le=0.9),
    db: Session = Depends(get_db),
    admin_user: User = Depends(get_admin_user)
):
    try:
        assigned_ids = {
            row[0] for row in
            db.query(StoryArticle.article_id).all()
        }

        articles = (
            db.query(Article)
            .order_by(Article.published_at.desc(), Article.id.desc())
            .limit(limit)
            .all()
        )

        unassigned = [
            a for a in articles if a.id not in assigned_ids
        ]

        article_dicts = [
            {
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "category_id": a.category_id,
                "published_at": a.published_at,
                "source": a.source
            }
            for a in unassigned
        ]

        groups = group_articles_with_scores(
            article_dicts, threshold=threshold
        )

        categories = {
            c.id: c.name for c in db.query(Category).all()
        }

        created_stories = []

        for group, actual_match_score in groups:
            first = group[0]
            category = categories.get(first.get("category_id"))

            story = Story(
                headline=first.get("title", "Untitled story")[:500],
                summary=first.get("description"),
                category=category or "General"
            )

            db.add(story)
            db.flush()

            for item in group:
                db.add(StoryArticle(
                    story_id=story.id,
                    article_id=item["id"],
                    match_score=actual_match_score
                ))

            created_stories.append({
                "story_id": story.id,
                "headline": story.headline,
                "article_count": len(group)
            })

        db.commit()

        return {
            "status": "success",
            "articles_scanned": len(articles),
            "unassigned_articles_scanned": len(unassigned),
            "stories_created": len(created_stories),
            "articles_linked": sum(
                x["article_count"] for x in created_stories
            ),
            "threshold": threshold,
            "stories": created_stories
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        logger.exception("StoryScope sync failed")
        raise HTTPException(
            status_code=500,
            detail="StoryScope sync failed"
        )


@router.get("/stories")
def get_stories(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db)
):
    stories = (
        db.query(Story)
        .order_by(Story.updated_at.desc(), Story.id.desc())
        .limit(limit)
        .all()
    )

    results = []

    for story in stories:
        links = (
            db.query(StoryArticle, Article)
            .join(Article, Article.id == StoryArticle.article_id)
            .filter(StoryArticle.story_id == story.id)
            .all()
        )

        results.append({
            "id": story.id,
            "headline": story.headline,
            "summary": story.summary,
            "category": story.category,
            "article_count": len(links),
            "articles": [
                article_data(article, link.match_score)
                for link, article in links
            ]
        })

    return {"total": len(results), "stories": results}


@router.get("/stories/{story_id}")
def get_story_detail(
    story_id: int,
    db: Session = Depends(get_db)
):
    story = db.query(Story).filter(
        Story.id == story_id
    ).first()

    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    links = (
        db.query(StoryArticle, Article)
        .join(Article, Article.id == StoryArticle.article_id)
        .filter(StoryArticle.story_id == story.id)
        .all()
    )

    return {
        "id": story.id,
        "headline": story.headline,
        "summary": story.summary,
        "category": story.category,
        "article_count": len(links),
        "articles": [
            article_data(article, link.match_score)
            for link, article in links
        ]
    }


@router.post("/stories/{story_id}/analyze")
def analyze_story_endpoint(
    story_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    story = db.query(Story).filter(
        Story.id == story_id
    ).first()

    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    links = (
        db.query(StoryArticle, Article)
        .join(Article, Article.id == StoryArticle.article_id)
        .filter(StoryArticle.story_id == story_id)
        .order_by(Article.published_at.desc(), Article.id.desc())
        .limit(8)
        .all()
    )

    articles = [
        {
            "title": article.title,
            "description": article.description,
            "source": article.source,
            "published_at": (
                article.published_at.isoformat()
                if article.published_at else None
            )
        }
        for link, article in links
    ]

    if not articles:
        raise HTTPException(
            status_code=404,
            detail="No source articles found for this story"
        )

    try:
        analysis = analyze_story(story.headline, articles)

        return {
            "story_id": story.id,
            "headline": story.headline,
            "sources_analyzed": len(articles),
            "analysis": analysis,
            "disclaimer": (
                "AI analysis is based only on supplied reports. "
                "It is not independent fact verification."
            )
        }

    except ValueError:
        logger.exception("StoryScope AI analysis configuration or input error")
        raise HTTPException(
            status_code=503,
            detail="Story analysis is currently unavailable"
        )

    except Exception:
        logger.exception("StoryScope AI analysis failed")
        raise HTTPException(
            status_code=502,
            detail="Story analysis failed"
        )
