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
from backend.routes import auth, users


@pytest.fixture
def client():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine
    )

    Base.metadata.create_all(bind=test_engine)

    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    limiter._storage.reset()
    app.include_router(auth.router, prefix="/api")
    app.include_router(users.router, prefix="/api")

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
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


def user_data():
    return {
        "username": "integration_user",
        "email": "integration@example.com",
        "full_name": "Integration Test",
        "password": "StrongPass123"
    }


def test_register_new_user(client):
    response = client.post("/api/auth/register", json=user_data())

    assert response.status_code == 200
    assert response.json()["username"] == "integration_user"


def test_duplicate_registration(client):
    client.post("/api/auth/register", json=user_data())

    response = client.post("/api/auth/register", json=user_data())

    assert response.status_code == 409


def test_successful_login(client):
    client.post("/api/auth/register", json=user_data())

    response = client.post(
        "/api/auth/login",
        json={
            "email": "integration@example.com",
            "password": "StrongPass123"
        }
    )

    assert response.status_code == 200
    assert "access_token" in response.json()


def test_wrong_password(client):
    client.post("/api/auth/register", json=user_data())

    response = client.post(
        "/api/auth/login",
        json={
            "email": "integration@example.com",
            "password": "WrongPassword123"
        }
    )

    assert response.status_code == 401


def test_profile_without_token(client):
    response = client.get("/api/users/me")

    assert response.status_code == 401


def test_profile_with_valid_token(client):
    client.post("/api/auth/register", json=user_data())

    login_response = client.post(
        "/api/auth/login",
        json={
            "email": "integration@example.com",
            "password": "StrongPass123"
        }
    )

    token = login_response.json()["access_token"]

    response = client.get(
        "/api/users/me",
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200
    assert response.json()["username"] == "integration_user"

def test_login_rate_limit_returns_429(client):
    payload = {
        "email": "missing@example.com",
        "password": "WrongPassword123"
    }

    responses = [
        client.post("/api/auth/login", json=payload)
        for _ in range(6)
    ]

    assert all(response.status_code == 401 for response in responses[:5])
    assert responses[5].status_code == 429
