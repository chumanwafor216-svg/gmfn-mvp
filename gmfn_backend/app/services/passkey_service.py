from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.db.models import User
from app.db.passkey_models import WebAuthnChallenge


PASSKEY_REVERIFICATION_OPERATION = "passkey_reverification"
PASSKEY_PASSWORD_SESSION_OPERATION = "passkey_password_session"
PASSKEY_REVERIFICATION_TTL = timedelta(minutes=5)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _secret() -> str:
    return (
        str(os.getenv("GSN_WEBAUTHN_RATE_SECRET", "") or "").strip()
        or str(os.getenv("GMFN_SECRET_KEY", "") or "").strip()
        or str(os.getenv("SECRET_KEY", "") or "").strip()
    )


def _session_hash(token: str, *, operation: str = PASSKEY_REVERIFICATION_OPERATION) -> str:
    secret = _secret()
    if not secret or not str(token or "").strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "passkey_reverification_required",
                "message": "A fresh authenticated verification is required for this passkey action.",
            },
        )
    value = f"{str(token).strip()}|{operation}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), value, hashlib.sha256).hexdigest()


def _issue_passkey_grant(
    db: Session,
    *,
    user: User,
    access_token: str,
    operation: str,
) -> str:
    grant = secrets.token_bytes(32)
    now = _now()
    db.add(
        WebAuthnChallenge(
            user_id=int(user.id),
            operation=operation,
            challenge_hash=hashlib.sha256(grant).hexdigest(),
            requester_hash=_session_hash(access_token, operation=operation),
            expires_at=now + PASSKEY_REVERIFICATION_TTL,
            created_at=now,
        )
    )
    db.commit()
    return base64.urlsafe_b64encode(grant).rstrip(b"=").decode("ascii")


def issue_passkey_reverification_grant(
    db: Session,
    *,
    user: User,
    access_token: str,
) -> str:
    return _issue_passkey_grant(
        db,
        user=user,
        access_token=access_token,
        operation=PASSKEY_REVERIFICATION_OPERATION,
    )


def issue_passkey_password_session_grant(
    db: Session,
    *,
    user: User,
    access_token: str,
) -> str:
    return _issue_passkey_grant(
        db,
        user=user,
        access_token=access_token,
        operation=PASSKEY_PASSWORD_SESSION_OPERATION,
    )


def require_passkey_reverification_grant(
    db: Session,
    *,
    user: User,
    access_token: str | None,
    grant: str | None,
    consume: bool = False,
) -> WebAuthnChallenge:
    if not access_token or not grant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "passkey_reverification_required",
                "message": "Verify your private recovery challenge for this passkey action.",
                "next_action": "verify_private_recovery",
            },
        )
    try:
        raw_grant = base64.urlsafe_b64decode(str(grant).strip() + "=" * (-len(str(grant).strip()) % 4))
    except Exception as exc:
        raise HTTPException(status_code=403, detail={"code": "passkey_reverification_required", "message": "The passkey verification step is invalid or expired."}) from exc

    row = (
        db.query(WebAuthnChallenge)
        .filter(WebAuthnChallenge.user_id == int(user.id))
        .filter(
            WebAuthnChallenge.operation.in_(
                (PASSKEY_REVERIFICATION_OPERATION, PASSKEY_PASSWORD_SESSION_OPERATION)
            )
        )
        .filter(WebAuthnChallenge.challenge_hash == hashlib.sha256(raw_grant).hexdigest())
        .with_for_update()
        .first()
    )
    now = _now()
    if (
        not row
        or row.used_at is not None
        or not _as_utc(row.expires_at)
        or _as_utc(row.expires_at) < now
        or not hmac.compare_digest(
            row.requester_hash,
            _session_hash(access_token, operation=row.operation),
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "passkey_reverification_required",
                "message": "The passkey verification step is invalid, expired, or belongs to another session.",
            },
        )

    if consume:
        changed = (
            db.execute(
                update(WebAuthnChallenge)
                .where(WebAuthnChallenge.id == row.id)
                .where(WebAuthnChallenge.used_at.is_(None))
                .values(used_at=now)
            ).rowcount
            or 0
        )
        if changed != 1:
            db.rollback()
            raise HTTPException(status_code=403, detail={"code": "passkey_reverification_required", "message": "The passkey verification step has already been used."})
        db.commit()
        db.refresh(row)
    return row
