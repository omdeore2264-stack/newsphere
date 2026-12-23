import io

import pytest
from fastapi import FastAPI
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from backend.limiter import limiter
from fastapi.testclient import TestClient
from fastapi.staticfiles import StaticFiles
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from PIL import Image

from backend.database import Base
from backend.dependencies import get_db
from backend.models.user import User
from backend.routes import auth, profile


@pytest.fixture
def client(tmp_path, monkeypatch):
    upload_dir = tmp_path / "profile_pictures"
    upload_dir.mkdir()
    monkeypatch.setattr(profile, "UPLOAD_DIR", upload_dir)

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
    app.include_router(profile.router, prefix="/api")
    app.mount(
        "/uploads/profile_pictures",
        StaticFiles(directory=str(upload_dir)),
        name="profile_pictures"
    )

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


def create_user_token(client):
    client.post(
        "/api/auth/register",
        json={
            "username": "pictureuser",
            "email": "picture@example.com",
            "password": "TestPassword123",
            "full_name": "Picture User"
        }
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "picture@example.com",
            "password": "TestPassword123"
        }
    )

    assert response.status_code == 200
    return response.json()["access_token"]


def create_png():
    image = Image.new("RGB", (64, 64), "blue")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_upload_requires_authentication(client):
    response = client.post(
        "/api/profile/picture",
        files={"file": ("avatar.png", create_png(), "image/png")}
    )
    assert response.status_code == 401


def test_valid_profile_picture_upload(client):
    token = create_user_token(client)

    response = client.post(
        "/api/profile/picture",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("avatar.png", create_png(), "image/png")}
    )

    assert response.status_code == 200

    picture_url = response.json()["profile_picture"]
    assert picture_url.startswith("/uploads/profile_pictures/")

    filename = picture_url.rsplit("/", 1)[-1]
    saved_file = profile.UPLOAD_DIR / filename

    assert saved_file.exists()

    with Image.open(saved_file) as image:
        assert image.format == "JPEG"

    db = client.app.state.TestingSessionLocal()
    try:
        user = db.query(User).filter(
            User.username == "pictureuser"
        ).first()
        assert user.profile_picture == picture_url
    finally:
        db.close()

    image_response = client.get(picture_url)
    assert image_response.status_code == 200


def test_invalid_image_is_rejected(client):
    token = create_user_token(client)

    response = client.post(
        "/api/profile/picture",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("fake.png", b"not an image", "image/png")}
    )

    assert response.status_code == 400


def test_oversized_image_is_rejected(client):
    token = create_user_token(client)

    large_file = b"x" * (2 * 1024 * 1024 + 1)

    response = client.post(
        "/api/profile/picture",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("large.png", large_file, "image/png")}
    )

    assert response.status_code == 413
