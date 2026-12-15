"""Checks the Firebase sign-in token that the browser sends with a request.

The browser signs people in with Firebase (Google or email); each request then carries
the person's ID token as `Authorization: Bearer <token>`. We verify its signature against
Google's published public keys, plus its issuer, audience and expiry. No password and no
secret key ever reaches this server, and nothing needs to be stored to know who is calling.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import jwt
from django.conf import settings

log = logging.getLogger(__name__)

JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"


class AuthError(Exception):
    """The request has no valid sign-in. `message` is safe to show to the person."""

    def __init__(self, message: str, status: int = 401):
        super().__init__(message)
        self.message = message
        self.status = status


@dataclass(frozen=True)
class Claims:
    uid: str
    email: str | None
    email_verified: bool
    provider: str | None = None  # 'google.com', 'password', ...


_jwk_client: jwt.PyJWKClient | None = None


def _signing_key(token: str):
    """The public key that signed `token` (keys are cached between requests)."""
    global _jwk_client
    if _jwk_client is None:
        _jwk_client = jwt.PyJWKClient(JWKS_URL, cache_keys=True, lifespan=3600, timeout=10)
    return _jwk_client.get_signing_key_from_jwt(token).key


def verify_bearer(header: str | None) -> Claims:
    project = getattr(settings, "FIREBASE_PROJECT_ID", "")
    if not project:
        raise AuthError("Sign-in is not set up on this server.", status=503)
    if not header or not header.lower().startswith("bearer "):
        raise AuthError("Sign in to continue.")
    token = header[7:].strip()
    if not token or len(token) > 8192:
        raise AuthError("Sign in to continue.")
    try:
        key = _signing_key(token)
        payload = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=project,
            issuer=f"https://securetoken.google.com/{project}",
            options={"require": ["exp", "iat", "sub", "aud", "iss"]},
        )
    except jwt.PyJWKClientConnectionError as exc:
        log.warning("could not fetch Firebase signing keys: %s", type(exc).__name__)
        raise AuthError("Could not check your sign-in right now. Please try again.", status=503) from None
    except jwt.PyJWTError as exc:
        log.info("rejected sign-in token: %s", type(exc).__name__)
        raise AuthError("Your sign-in has expired or is not valid. Please sign in again.") from None
    uid = payload.get("sub")
    if not isinstance(uid, str) or not uid or len(uid) > 128:
        raise AuthError("Your sign-in is not valid. Please sign in again.")
    email = payload.get("email")
    firebase = payload.get("firebase")
    provider = firebase.get("sign_in_provider") if isinstance(firebase, dict) else None
    return Claims(
        uid=uid,
        email=email if isinstance(email, str) else None,
        email_verified=payload.get("email_verified") is True,
        provider=provider if isinstance(provider, str) else None,
    )
