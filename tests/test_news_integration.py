import pytest

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base
from backend.models.article import Article
from backend.models.category import Category
from backend.routes import news


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    db.add(Category(name="Technology", slug="technology"))
    db.commit()

    news.news_cache.clear()

    try:
        yield db
    finally:
        db.close()
        news.news_cache.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_rss_articles_are_saved_to_database(db_session, monkeypatch):
    articles = [{
        "title": "New AI Technology",
        "description": "AI update",
        "url": "https://example.com/new-ai",
        "image_url": None,
        "source": "Test Source",
        "category": "Technology",
        "published_at": ""
    }]

    monkeypatch.setattr(news, "fetch_news", lambda category: articles)

    result = news.get_cached_news("Technology", db_session)

    assert len(result) == 1
    assert db_session.query(Article).count() == 1
    assert db_session.query(Article).first().category_id == 1


def test_duplicate_rss_article_not_inserted(db_session, monkeypatch):
    article = {
        "title": "Duplicate News",
        "url": "https://example.com/duplicate",
        "description": "Test",
        "source": "Test Source",
        "category": "Technology"
    }

    monkeypatch.setattr(news, "fetch_news", lambda category: [article])

    news.get_cached_news("Technology", db_session)

    news.news_cache.clear()

    news.get_cached_news("Technology", db_session)

    assert db_session.query(Article).count() == 1


def test_database_fallback_when_rss_is_empty(db_session, monkeypatch):
    db_session.add(Article(
        title="Saved Technology News",
        url="https://example.com/saved",
        description="Previously saved article",
        source="Test Source",
        category_id=1
    ))
    db_session.commit()

    monkeypatch.setattr(news, "fetch_news", lambda category: [])

    result = news.get_cached_news("Technology", db_session)

    assert len(result) == 1
    assert result[0]["title"] == "Saved Technology News"
