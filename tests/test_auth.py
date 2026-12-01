import time
import json
import hmac
import hashlib
import base64

from backend.utils.security import (
    create_access_token,
    verify_access_token,
    hash_password,
    verify_password
)
from backend.config import settings


def test_valid_token():
    token = create_access_token(123)
    assert verify_access_token(token) == 123


def test_tampered_token():
    token = create_access_token(123)
    encoded, signed = token.split(".")
    tampered = encoded + "." + signed[:-1] + ("A" if signed[-1] != "A" else "B")
    assert verify_access_token(tampered) is None


def test_invalid_token():
    assert verify_access_token("invalid.token") is None


def test_expired_token():
    payload = {
        "sub": "123",
        "exp": int(time.time()) - 60
    }

    encoded = base64.urlsafe_b64encode(
        json.dumps(payload).encode()
    ).decode().rstrip("=")

    signature = hmac.new(
        settings.SECRET_KEY.encode(),
        encoded.encode(),
        hashlib.sha256
    ).digest()

    signed = base64.urlsafe_b64encode(
        signature
    ).decode().rstrip("=")

    expired_token = encoded + "." + signed

    assert verify_access_token(expired_token) is None


def test_password_hashing():
    password = "TestPassword123"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed)
    assert not verify_password("WrongPassword123", hashed)


def create_test_token(payload):
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload).encode()
    ).decode().rstrip("=")

    signature = hmac.new(
        settings.SECRET_KEY.encode(),
        encoded.encode(),
        hashlib.sha256
    ).digest()

    signed = base64.urlsafe_b64encode(
        signature
    ).decode().rstrip("=")

    return encoded + "." + signed


def test_missing_expiry_rejected():
    token = create_test_token({"sub": "123"})
    assert verify_access_token(token) is None


def test_invalid_user_id_rejected():
    token = create_test_token({
        "sub": "0",
        "exp": int(time.time()) + 300
    })
    assert verify_access_token(token) is None


def test_non_numeric_user_id_rejected():
    token = create_test_token({
        "sub": "abc",
        "exp": int(time.time()) + 300
    })
    assert verify_access_token(token) is None


def test_malformed_payload_rejected():
    encoded = base64.urlsafe_b64encode(
        b"not-valid-json"
    ).decode().rstrip("=")

    signature = hmac.new(
        settings.SECRET_KEY.encode(),
        encoded.encode(),
        hashlib.sha256
    ).digest()

    signed = base64.urlsafe_b64encode(
        signature
    ).decode().rstrip("=")

    token = encoded + "." + signed

    assert verify_access_token(token) is None
