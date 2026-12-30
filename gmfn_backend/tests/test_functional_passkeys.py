from __future__ import annotations

import base64
import hashlib
from datetime import timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy import inspect

from app.db.database import SessionLocal, engine
from app.db.passkey_models import WebAuthnChallenge, WebAuthnCredential
from app.db.models import User
from app.api.routes import passkeys as passkey_routes
from app.api.routes.passkeys import (
    PasskeyRegistrationFinishIn,
    _consume_challenge,
    _now,
    _require_recent_reverification,
    registration_verify,
)
from app.core.security import create_access_token, decode_token, get_password_hash
from app.services.passkey_service import (
    PASSKEY_PASSWORD_SESSION_OPERATION,
    PASSKEY_REVERIFICATION_OPERATION,
    issue_passkey_password_session_grant,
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


def test_password_session_enrollment_grant_is_fresh_and_session_bound(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    with SessionLocal() as db:
        user = User(
            email="passkey-password-session@example.com",
            hashed_password=get_password_hash("correct-password"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        token = create_access_token(
            data={
                "sub": user.email,
                "auth_method": "password",
                "auth_time": int(_now().timestamp()),
                "session_id": "session-one-signed-id",
            }
        )

        response = client.post(
            "/auth/passkeys/enrollment/grant",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 200, response.text
        grant = response.json()["passkey_reverification_token"]

        require_passkey_reverification_grant(
            db,
            user=user,
            access_token=token,
            grant=grant,
        )
        with pytest.raises(HTTPException) as revocation_grant:
            _require_recent_reverification(
                db,
                user,
                access_token=token,
                reverification_token=grant,
            )
        assert revocation_grant.value.status_code == 403

        wrong_password = client.post(
            "/auth/passkeys/enrollment/confirm-password",
            headers={"Authorization": f"Bearer {token}"},
            json={"password": "not-the-password"},
        )
        assert wrong_password.status_code == 401, wrong_password.text
        confirmed = client.post(
            "/auth/passkeys/enrollment/confirm-password",
            headers={"Authorization": f"Bearer {token}"},
            json={"password": "correct-password"},
        )
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()["eligible"] is True

        with pytest.raises(HTTPException) as different_session:
            require_passkey_reverification_grant(
                db,
                user=user,
                access_token="another-session",
                grant=grant,
            )
        assert different_session.value.status_code == 403

        stale_token = create_access_token(
            data={
                "sub": user.email,
                "auth_method": "password",
                "auth_time": int((_now() - timedelta(minutes=6)).timestamp()),
                "session_id": "stale-signed-id",
            }
        )
        stale = client.post(
            "/auth/passkeys/enrollment/grant",
            headers={"Authorization": f"Bearer {stale_token}"},
        )
        assert stale.status_code == 403, stale.text
        assert stale.json()["detail"]["code"] == "passkey_password_confirmation_required"

        password_grant = issue_passkey_password_session_grant(
            db,
            user=user,
            access_token=token,
        )
        row = db.query(WebAuthnChallenge).filter(
            WebAuthnChallenge.challenge_hash == hashlib.sha256(
                _decode_challenge(password_grant)
            ).hexdigest()
        ).one()
        row.expires_at = _now() - timedelta(seconds=1)
        db.add(row)
        db.commit()
        with pytest.raises(HTTPException) as expired:
            require_passkey_reverification_grant(
                db,
                user=user,
                access_token=token,
                grant=password_grant,
            )
        assert expired.value.status_code == 403


def test_password_login_issues_unique_signed_session_ids(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    with SessionLocal() as db:
        db.add(User(email="password-session@example.com", hashed_password=get_password_hash("correct-password")))
        db.commit()

    first = client.post(
        "/auth/login",
        data={"username": "password-session@example.com", "password": "correct-password"},
    )
    second = client.post(
        "/auth/login",
        data={"username": "password-session@example.com", "password": "correct-password"},
    )
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    first_claims = decode_token(first.json()["access_token"])
    second_claims = decode_token(second.json()["access_token"])
    assert first_claims["auth_method"] == "password"
    assert second_claims["auth_method"] == "password"
    assert first_claims["session_id"]
    assert second_claims["session_id"]
    assert first_claims["session_id"] != second_claims["session_id"]


def test_password_confirmation_failures_are_rate_limited(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    with SessionLocal() as db:
        user = User(
            email="passkey-confirm-rate@example.com",
            hashed_password=get_password_hash("correct-password"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        token = create_access_token(
            data={
                "sub": user.email,
                "auth_method": "password",
                "auth_time": int(_now().timestamp()),
                "session_id": "rate-limit-session-id",
            }
        )

    headers = {"Authorization": f"Bearer {token}"}
    for attempt in range(5):
        failed = client.post(
            "/auth/passkeys/enrollment/confirm-password",
            headers={**headers, "User-Agent": f"ux08a-requester-{attempt}"},
            json={"password": "wrong-password"},
        )
        assert failed.status_code == 401, failed.text

    limited = client.post(
        "/auth/passkeys/enrollment/confirm-password",
        headers={**headers, "User-Agent": "ux08a-requester-sixth"},
        json={"password": "wrong-password"},
    )
    assert limited.status_code == 429, limited.text
    assert limited.json()["detail"]["code"] == "passkey_password_confirmation_rate_limited"


def test_initial_enrollment_grant_rejects_existing_active_passkey(client, monkeypatch):
    monkeypatch.setenv("GMFN_DEV_MODE", "1")
    monkeypatch.setenv("SECRET_KEY", "passkey-test-secret")
    monkeypatch.setenv("GSN_WEBAUTHN_RP_ID", "localhost")
    monkeypatch.setenv("GSN_WEBAUTHN_ORIGIN", "http://localhost:5173")

    with SessionLocal() as db:
        user = User(
            email="passkey-already-enrolled@example.com",
            hashed_password=get_password_hash("correct-password"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        db.add(
            WebAuthnCredential(
                user_id=int(user.id),
                credential_id=b"existing-passkey-credential",
                public_key=b"existing-passkey-public-key",
                sign_count=0,
                label="Existing passkey",
                created_at=_now(),
            )
        )
        db.commit()
        token = create_access_token(
            data={
                "sub": user.email,
                "auth_method": "password",
                "auth_time": int(_now().timestamp()),
                "session_id": "already-enrolled-session-id",
            }
        )

    response = client.post(
        "/auth/passkeys/enrollment/grant",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 409, response.text
    assert response.json()["detail"]["code"] == "passkey_already_enrolled"


def test_registration_verification_guard_rejects_existing_active_passkey(monkeypatch):
    with SessionLocal() as db:
        user = User(
            email="passkey-registration-guard@example.com",
            hashed_password=get_password_hash("correct-password"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        db.add(
            WebAuthnCredential(
                user_id=int(user.id),
                credential_id=b"registration-guard-credential",
                public_key=b"registration-guard-public-key",
                sign_count=0,
                label="Existing passkey",
                created_at=_now(),
            )
        )
        db.commit()

        monkeypatch.setattr(passkey_routes, "_public_config", lambda: ("localhost", "http://localhost:5173"))
        monkeypatch.setattr(
            passkey_routes,
            "_require_recent_reverification",
            lambda *args, **kwargs: SimpleNamespace(operation=PASSKEY_PASSWORD_SESSION_OPERATION),
        )
        monkeypatch.setattr(passkey_routes, "_challenge_from_payload", lambda credential: b"registration-challenge")
        monkeypatch.setattr(
            passkey_routes,
            "_consume_challenge",
            lambda *args, **kwargs: SimpleNamespace(user_id=int(user.id)),
        )
        monkeypatch.setattr(
            passkey_routes,
            "verify_registration_response",
            lambda **kwargs: SimpleNamespace(
                credential_id=b"new-registration-credential",
                credential_public_key=b"new-registration-public-key",
                sign_count=0,
            ),
        )

        with pytest.raises(HTTPException) as exc:
            registration_verify(
                PasskeyRegistrationFinishIn(credential={"id": "synthetic"}),
                db=db,
                current_user=user,
                access_token="synthetic-access-token",
                reverification_token="synthetic-reverification-token",
            )

    assert exc.value.status_code == 409
    assert exc.value.detail["code"] == "passkey_already_enrolled"


def test_recovery_verified_registration_allows_second_active_passkey(monkeypatch):
    with SessionLocal() as db:
        user = User(
            email="passkey-recovery-second@example.com",
            hashed_password=get_password_hash("correct-password"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        db.add(
            WebAuthnCredential(
                user_id=int(user.id),
                credential_id=b"recovery-existing-credential",
                public_key=b"recovery-existing-public-key",
                sign_count=0,
                label="Existing passkey",
                created_at=_now(),
            )
        )
        db.commit()

        monkeypatch.setattr(passkey_routes, "_public_config", lambda: ("localhost", "http://localhost:5173"))
        monkeypatch.setattr(
            passkey_routes,
            "_require_recent_reverification",
            lambda *args, **kwargs: SimpleNamespace(operation=PASSKEY_REVERIFICATION_OPERATION),
        )
        monkeypatch.setattr(passkey_routes, "_challenge_from_payload", lambda credential: b"recovery-registration-challenge")
        monkeypatch.setattr(
            passkey_routes,
            "_consume_challenge",
            lambda *args, **kwargs: SimpleNamespace(user_id=int(user.id)),
        )
        monkeypatch.setattr(
            passkey_routes,
            "verify_registration_response",
            lambda **kwargs: SimpleNamespace(
                credential_id=b"recovery-second-credential",
                credential_public_key=b"recovery-second-public-key",
                sign_count=0,
            ),
        )

        response = registration_verify(
            PasskeyRegistrationFinishIn(credential={"id": "synthetic"}),
            db=db,
            current_user=user,
            access_token="synthetic-access-token",
            reverification_token="synthetic-reverification-token",
        )

        active_count = (
            db.query(WebAuthnCredential)
            .filter(WebAuthnCredential.user_id == int(user.id))
            .filter(WebAuthnCredential.revoked_at.is_(None))
            .count()
        )

    assert response["ok"] is True
    assert active_count == 2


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
