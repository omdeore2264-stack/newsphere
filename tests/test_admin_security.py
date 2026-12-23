from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient

from backend.dependencies import get_admin_user, get_current_user, get_db
from backend.models.user import User


def create_test_client(user=None):
    app = FastAPI()

    @app.get("/admin-check")
    def admin_check(admin: User = Depends(get_admin_user)):
        return {"status": "authorized", "username": admin.username}

    app.dependency_overrides[get_db] = lambda: None

    if user is not None:
        app.dependency_overrides[get_current_user] = lambda: user

    return TestClient(app)


def make_user(is_admin=False):
    return User(
        id=1,
        username="test_user",
        email="test@example.com",
        hashed_password="test-hash",
        is_active=True,
        is_admin=is_admin
    )


def test_admin_endpoint_requires_authentication():
    client = create_test_client()

    response = client.get("/admin-check")

    assert response.status_code == 401


def test_normal_user_is_forbidden():
    client = create_test_client(make_user(is_admin=False))

    response = client.get("/admin-check")

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin privileges required"


def test_admin_user_is_authorized():
    client = create_test_client(make_user(is_admin=True))

    response = client.get("/admin-check")

    assert response.status_code == 200
    assert response.json()["status"] == "authorized"
