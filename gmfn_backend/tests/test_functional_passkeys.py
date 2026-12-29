from __future__ import annotations

import base64
import hashlib
from datetime import timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import inspect

from app.db.database import SessionLocal, engine
from app.db.passkey_models import WebAuthnChallenge, WebAuthnCredential
from app.db.models import User
from app.api.routes.passkeys import _consume_challenge, _now
from app.services.passkey_service import (
    issue_passkey_reverification_grant,
    require_passkey_reverification_grant,
)


def _decode_challenge(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def test_passkey_migration_creates_public_credential_and_challenge_tables():
    tables = set(inspect(engine).get_table_names())
    assert "webauthn_credentials" in tables
    assert "webauthn_challenges" in tables


def test_passkey_options_are_explicitly_configured_and_identifier_free(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    response = client.post("/auth/passkeys/authentication/options")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["rpId"] == "localhost"
    assert body["userVerification"] == "required"
    assert "allowCredentials" not in body or body["allowCredentials"] == []
    assert body["challenge"]


def test_passkey_registration_requires_recent_existing_reverification(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    response = client.post("/auth/passkeys/registration/options")

    assert response.status_code == 403, response.text
    assert response.json()["detail"]["code"] == "passkey_reverification_required"


def test_passkey_challenge_is_single_use(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    body = client.post("/auth/passkeys/authentication/options").json()
    client_data = {"challenge": body["challenge"]}
    challenge = _decode_challenge(client_data["challenge"])

    with SessionLocal() as db:
        first = _consume_challenge(db, challenge=challenge, operation="authentication")
        assert first.used_at is not None
        with pytest.raises(HTTPException) as exc:
            _consume_challenge(db, challenge=challenge, operation="authentication")
        assert exc.value.status_code == 401


def test_passkey_challenge_expires_before_consumption():
    challenge = b"expired-passkey-challenge"
    with SessionLocal() as db:
        row = WebAuthnChallenge(
            operation="authentication",
            challenge_hash=hashlib.sha256(challenge).hexdigest(),
            requester_hash="test-requester",
            expires_at=_now() - timedelta(seconds=1),
            created_at=_now() - timedelta(minutes=3),
        )
        db.add(row)
        db.commit()

        with pytest.raises(HTTPException) as exc:
            _consume_challenge(db, challenge=challenge, operation="authentication")

        assert exc.value.status_code == 401
        assert "expired" in str(exc.value.detail).lower()


def test_revoked_credentials_are_not_returned(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    with SessionLocal() as db:
        db.add(
            WebAuthnCredential(
                user_id=1,
                credential_id=b"revoked-credential",
                public_key=b"public-key",
                sign_count=0,
                label="Revoked device",
                created_at=_now(),
                revoked_at=_now(),
            )
        )
        db.commit()

    response = client.get("/auth/passkeys")

    assert response.status_code == 200, response.text
    assert response.json()["passkeys"] == []


def test_passkeys_require_https_outside_local_development(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "0")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "example.com")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://example.com")

    response = client.post("/auth/passkeys/authentication/options")

    assert response.status_code == 503, response.text
    assert response.json()["detail"]["code"] == "passkey_not_configured"


def test_passkey_reverification_grant_is_bound_to_session_and_single_use(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    with SessionLocal() as db:
        user = User(email="passkey-owner@example.com", hashed_password="active")
        db.add(user)
        db.commit()
        db.refresh(user)

        grant = issue_passkey_reverification_grant(
            db,
            user=user,
            access_token="session-one",
        )
        require_passkey_reverification_grant(
            db,
            user=user,
            access_token="session-one",
            grant=grant,
        )
        with pytest.raises(HTTPException) as different_session:
            require_passkey_reverification_grant(
                db,
                user=user,
                access_token="session-two",
                grant=grant,
            )
        assert different_session.value.status_code == 403

        require_passkey_reverification_grant(
            db,
            user=user,
            access_token="session-one",
            grant=grant,
            consume=True,
        )
        with pytest.raises(HTTPException) as replay:
            require_passkey_reverification_grant(
                db,
                user=user,
                access_token="session-one",
                grant=grant,
            )
        assert replay.value.status_code == 403


def test_passkey_reverification_grant_expires(monkeypatch):
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    with SessionLocal() as db:
        user = User(email="passkey-expiry@example.com", hashed_password="active")
        db.add(user)
        db.commit()
        db.refresh(user)
        grant = issue_passkey_reverification_grant(
            db,
            user=user,
            access_token="session-expiry",
        )
        row = db.query(WebAuthnChallenge).filter(WebAuthnChallenge.user_id == int(user.id)).one()
        row.expires_at = _now() - timedelta(seconds=1)
        db.add(row)
        db.commit()

        with pytest.raises(HTTPException) as expired:
            require_passkey_reverification_grant(
                db,
                user=user,
                access_token="session-expiry",
                grant=grant,
            )
        assert expired.value.status_code == 403


def test_passkey_config_requires_explicit_approved_https_origin(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "0")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "gmfn-frontend.onrender.com")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "https://gmfn-frontend.onrender.com")
    monkeypatch.delenv("GSN_WEBAUTHN_ALLOWED_ORIGINS", raising=False)

    unavailable = client.get("/auth/passkeys/config")
    assert unavailable.status_code == 200
    assert unavailable.json()["available"] is False

    monkeypatch.setenv("GSN_WEBAUTHN_ALLOWED_ORIGINS", "https://gmfn-frontend.onrender.com")
    available = client.get("/auth/passkeys/config")
    assert available.status_code == 200
    assert available.json() == {
        "ok": True,
        "available": True,
        "rp_id": "gmfn-frontend.onrender.com",
        "origin": "https://gmfn-frontend.onrender.com",
    }
