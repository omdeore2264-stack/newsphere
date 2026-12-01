from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy.orm import Session
from backend.dependencies import get_db, get_current_user
from backend.models.user import User
from backend.models.article import Article
from backend.models.bookmark import Bookmark

router = APIRouter(prefix="/bookmarks", tags=["Bookmarks"])


class BookmarkCreate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    url: HttpUrl
    description: str | None = None
    image_url: HttpUrl | None = None
    source: str | None = None
    category: str | None = None


@router.get("/")
def get_bookmarks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    rows = (
        db.query(Bookmark, Article)
        .join(Article, Bookmark.article_id == Article.id)
        .filter(Bookmark.user_id == current_user.id)
        .order_by(Bookmark.created_at.desc())
        .all()
    )

    return {
        "total": len(rows),
        "bookmarks": [
            {
                "article_id": article.id,
                "title": article.title,
                "url": article.url,
                "description": article.description,
                "image_url": article.image_url,
                "source": article.source,
                "saved_at": bookmark.created_at
            }
            for bookmark, article in rows
        ]
    }


@router.post("/", status_code=201)
def add_bookmark(
    data: BookmarkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    article_url = str(data.url)

    article = db.query(Article).filter(Article.url == article_url).first()

    if not article:
        article = Article(
            title=data.title,
            url=article_url,
            description=data.description,
            image_url=str(data.image_url) if data.image_url else None,
            source=data.source
        )
        db.add(article)
        db.flush()

    existing = db.query(Bookmark).filter(
        Bookmark.user_id == current_user.id,
        Bookmark.article_id == article.id
    ).first()

    if existing:
        return {
            "message": "Article already bookmarked",
            "article_id": article.id
        }

    bookmark = Bookmark(
        user_id=current_user.id,
        article_id=article.id
    )
    db.add(bookmark)
    db.commit()

    return {
        "message": "Bookmark saved successfully",
        "article_id": article.id
    }


@router.delete("/{article_id}")
def remove_bookmark(
    article_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    bookmark = db.query(Bookmark).filter(
        Bookmark.user_id == current_user.id,
        Bookmark.article_id == article_id
    ).first()

    if not bookmark:
        raise HTTPException(status_code=404, detail="Bookmark not found")

    db.delete(bookmark)
    db.commit()

    return {"message": "Bookmark removed successfully"}
