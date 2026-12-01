from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base
from backend.models.article import Article
from backend.models.category import Category
from backend.services.article_service import save_articles_to_db


def test_save_articles_and_skip_duplicates():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    try:
        db.add(Category(name="Technology", slug="technology"))
        db.commit()

        article = {
            "title": "Test AI News",
            "url": "https://example.com/ai-news",
            "description": "AI technology update",
            "source": "Test Source",
            "category": "Technology"
        }

        first = save_articles_to_db([article], db)
        second = save_articles_to_db([article], db)

        saved_article = db.query(Article).filter(
            Article.url == article["url"]
        ).first()

        assert first["saved"] == 1
        assert second["saved"] == 0
        assert second["skipped"] == 1
        assert saved_article.category_id == 1

    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_invalid_article_is_skipped():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    try:
        result = save_articles_to_db(
            [{"title": "", "url": ""}],
            db
        )

        assert result["saved"] == 0
        assert result["skipped"] == 1

    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()

def test_get_articles_from_db():
    from backend.services.article_service import get_articles_from_db

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    try:
        category = Category(name="Technology", slug="technology")
        db.add(category)
        db.flush()

        db.add(Article(
            title="Test Technology News",
            url="https://example.com/technology",
            description="Technology update",
            source="Test Source",
            category_id=category.id
        ))
        db.commit()

        results = get_articles_from_db(db, "Technology")

        assert len(results) == 1
        assert results[0]["title"] == "Test Technology News"
        assert results[0]["category"] == "Technology"

    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_get_articles_from_db_empty_category():
    from backend.services.article_service import get_articles_from_db

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    try:
        results = get_articles_from_db(db, "Sports")
        assert results == []

    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
