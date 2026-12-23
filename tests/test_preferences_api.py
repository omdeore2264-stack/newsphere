import pytest

from fastapi import FastAPI
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from backend.limiter import limiter
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base
from backend.dependencies import get_db
from backend.models.user import User
from backend.models.user_preference import UserPreference
from backend.routes import auth, preferences


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine
    )

    Base.metadata.create_all(bind=engine)

    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    limiter._storage.reset()
    app.include_router(auth.router, prefix="/api")
    app.include_router(preferences.router, prefix="/api")

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def create_token(client):
    client.post(
        "/api/auth/register",
        json={
            "username": "preference_user",
            "email": "preference@example.com",
            "full_name": "Preference Test",
            "password": "StrongPass123"
        }
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "preference@example.com",
            "password": "StrongPass123"
        }
    )

    assert response.status_code == 200

    return {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }


def test_get_empty_preferences(client):
    headers = create_token(client)

    response = client.get("/api/preferences/", headers=headers)

    assert response.status_code == 200
    assert response.json()["categories"] == []


def test_update_preferences(client):
    headers = create_token(client)

    response = client.put(
        "/api/preferences/",
        json={"categories": ["Technology", "Science", "Sports"]},
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["categories"] == [
        "Technology", "Science", "Sports"
    ]


def test_duplicate_categories_are_removed(client):
    headers = create_token(client)

    response = client.put(
        "/api/preferences/",
        json={"categories": ["Technology", "Technology", "Sports"]},
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["categories"] == ["Technology", "Sports"]


def test_invalid_category_is_rejected(client):
    headers = create_token(client)

    response = client.put(
        "/api/preferences/",
        json={"categories": ["InvalidCategory"]},
        headers=headers
    )

    assert response.status_code == 422


def test_preferences_require_login(client):
    response = client.get("/api/preferences/")

    assert response.status_code == 401

    response = client.put(
        "/api/preferences/",
        json={"categories": ["Technology"]}
    )

    assert response.status_code == 401
