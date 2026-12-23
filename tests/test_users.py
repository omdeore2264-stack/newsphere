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
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSessionLocal = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)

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
    app.state.TestingSessionLocal = TestingSessionLocal

    with TestClient(app) as test_client:
        yield test_client

    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register_and_login(client, username="testuser", email="test@example.com"):
    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "password": "TestPassword123",
            "full_name": "Test User"
        }
    )
    assert response.status_code == 200

    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": "TestPassword123"}
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def test_users_list_requires_authentication(client):
    assert client.get("/api/users/").status_code == 401


def test_authenticated_users_list_hides_email(client):
    token = register_and_login(client)
    response = client.get(
        "/api/users/",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert "email" not in response.json()[0]


def test_public_profile_hides_email(client):
    register_and_login(client)
    response = client.get("/api/users/1")
    assert response.status_code == 200
    assert "email" not in response.json()


def test_private_profile_keeps_own_email(client):
    token = register_and_login(client)
    response = client.get(
        "/api/users/me",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    assert response.json()["email"] == "test@example.com"


def test_inactive_user_is_not_public(client):
    register_and_login(client)

    db = client.app.state.TestingSessionLocal()
    try:
        user = db.query(User).filter(User.username == "testuser").first()
        user.is_active = False
        db.commit()
        user_id = user.id
    finally:
        db.close()

    assert client.get(f"/api/users/{user_id}").status_code == 404

    token = register_and_login(
        client,
        username="activeuser",
        email="active@example.com"
    )
    response = client.get(
        "/api/users/",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    assert [u["username"] for u in response.json()] == ["activeuser"]


def test_nonexistent_public_profile_returns_404(client):
    assert client.get("/api/users/999999").status_code == 404
