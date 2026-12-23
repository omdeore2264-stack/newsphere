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
from backend.models.post import Post
from backend.models.comment import Comment
from backend.models.post_like import PostLike
from backend.routes import auth, posts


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
    app.include_router(posts.router, prefix="/api")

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
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


def create_user_and_token(client, username="community_user"):
    email = f"{username}@example.com"

    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "full_name": "Community Test",
            "password": "StrongPass123"
        }
    )
    assert response.status_code == 200

    response = client.post(
        "/api/auth/login",
        json={
            "email": email,
            "password": "StrongPass123"
        }
    )
    assert response.status_code == 200

    return {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }


def test_create_post_and_get_feed(client):
    headers = create_user_and_token(client)

    response = client.post(
        "/api/posts/",
        json={"content": "Hello NewsSphere Community!"},
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["content"] == "Hello NewsSphere Community!"

    feed = client.get("/api/posts/feed", headers=headers)

    assert feed.status_code == 200
    assert len(feed.json()) == 1


def test_like_and_unlike_post(client):
    headers = create_user_and_token(client)

    post = client.post(
        "/api/posts/",
        json={"content": "Test Like Feature"},
        headers=headers
    ).json()

    post_id = post["id"]

    response = client.post(
        f"/api/posts/{post_id}/like",
        headers=headers
    )
    assert response.status_code == 200

    feed = client.get("/api/posts/feed", headers=headers).json()
    assert feed[0]["likes_count"] == 1
    assert feed[0]["liked_by_me"] is True

    client.post(f"/api/posts/{post_id}/like", headers=headers)

    feed = client.get("/api/posts/feed", headers=headers).json()
    assert feed[0]["likes_count"] == 1

    response = client.delete(
        f"/api/posts/{post_id}/like",
        headers=headers
    )
    assert response.status_code == 200

    feed = client.get("/api/posts/feed", headers=headers).json()
    assert feed[0]["likes_count"] == 0
    assert feed[0]["liked_by_me"] is False


def test_add_and_get_comment(client):
    headers = create_user_and_token(client)

    post = client.post(
        "/api/posts/",
        json={"content": "Comment Test"},
        headers=headers
    ).json()

    post_id = post["id"]

    response = client.post(
        f"/api/posts/{post_id}/comments",
        json={"content": "Great post!"},
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["content"] == "Great post!"

    comments = client.get(
        f"/api/posts/{post_id}/comments",
        headers=headers
    )

    assert comments.status_code == 200
    assert len(comments.json()) == 1


def test_delete_comment(client):
    headers = create_user_and_token(client)

    post = client.post(
        "/api/posts/",
        json={"content": "Delete Comment Test"},
        headers=headers
    ).json()

    comment = client.post(
        f"/api/posts/{post['id']}/comments",
        json={"content": "Temporary comment"},
        headers=headers
    ).json()

    response = client.delete(
        f"/api/posts/comments/{comment['id']}",
        headers=headers
    )

    assert response.status_code == 200

    comments = client.get(
        f"/api/posts/{post['id']}/comments",
        headers=headers
    )

    assert comments.status_code == 200
    assert len(comments.json()) == 0


def test_delete_post(client):
    headers = create_user_and_token(client)

    post = client.post(
        "/api/posts/",
        json={"content": "Post to delete"},
        headers=headers
    ).json()

    response = client.delete(
        f"/api/posts/{post['id']}",
        headers=headers
    )

    assert response.status_code == 200

    feed = client.get("/api/posts/feed", headers=headers)
    assert feed.status_code == 200
    assert len(feed.json()) == 0


def test_community_authorization(client):
    response = client.get("/api/posts/feed")
    assert response.status_code == 401

    owner_headers = create_user_and_token(client, "post_owner")
    other_headers = create_user_and_token(client, "other_user")

    post = client.post(
        "/api/posts/",
        json={"content": "Owner's post"},
        headers=owner_headers
    ).json()

    response = client.delete(
        f"/api/posts/{post['id']}",
        headers=other_headers
    )

    assert response.status_code == 403
