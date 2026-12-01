
import hashlib
import hmac
import base64
import json
import time

from argon2 import PasswordHasher
from backend.config import settings

password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(hashed_password, password)
    except Exception:
        return False


def create_access_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": int(time.time()) + settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    }

    encoded = base64.urlsafe_b64encode(
        json.dumps(payload).encode()
    ).decode().rstrip("=")

    signature = hmac.new(
        settings.SECRET_KEY.encode(),
        encoded.encode(),
        hashlib.sha256
    ).digest()

    signed = base64.urlsafe_b64encode(signature).decode().rstrip("=")

    return f"{encoded}.{signed}"


def verify_access_token(token: str):
    try:
        if not isinstance(token, str) or not token:
            return None

        parts = token.split(".")
        if len(parts) != 2:
            return None

        encoded, signed = parts

        if not encoded or not signed:
            return None

        expected_signature = hmac.new(
            settings.SECRET_KEY.encode(),
            encoded.encode(),
            hashlib.sha256
        ).digest()

        expected = base64.urlsafe_b64encode(
            expected_signature
        ).decode().rstrip("=")

        if not hmac.compare_digest(signed, expected):
            return None

        payload = json.loads(
            base64.urlsafe_b64decode(
                encoded + "=" * (-len(encoded) % 4)
            )
        )

        if not isinstance(payload, dict):
            return None

        user_id = payload.get("sub")
        expiry = payload.get("exp")

        if not isinstance(user_id, str) or not user_id.isdigit():
            return None

        if int(user_id) <= 0:
            return None

        if type(expiry) is not int:
            return None

        if expiry <= int(time.time()):
            return None

        return int(user_id)

    except Exception:
        return None
