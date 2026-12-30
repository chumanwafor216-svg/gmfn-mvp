from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.core.auth import get_current_user, is_user_activation_pending
from app.core.security import create_access_token, decode_token, verify_password
from app.db.database import get_db
from app.db.identity_models import IdentityRecoveryProfile
from app.db.models import User
from app.db.passkey_models import WebAuthnChallenge, WebAuthnCredential
from app.services.identity_service import get_identity_risk_summary
from app.services.passkey_service import (
    PASSKEY_PASSWORD_SESSION_OPERATION,
    PASSKEY_REVERIFICATION_OPERATION,
    issue_passkey_password_session_grant,
    require_passkey_reverification_grant,
)


router = APIRouter(prefix="/auth/passkeys", tags=["auth-passkeys"])

CHALLENGE_TTL = timedelta(minutes=2)
RATE_WINDOW = timedelta(minutes=5)
RATE_LIMIT = 10
PASSWORD_SESSION_MAX_AGE = timedelta(minutes=5)
PASSWORD_CONFIRM_FAILURE_OPERATION = "password_confirm_failure"
PASSWORD_CONFIRM_FAILURE_LIMIT = 5
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


class PasskeyRegistrationFinishIn(BaseModel):
    credential: Dict[str, Any]
    label: Optional[str] = Field(default=None, max_length=80)


class PasskeyAuthenticationFinishIn(BaseModel):
    credential: Dict[str, Any]


class PasskeyPasswordConfirmIn(BaseModel):
    password: str = Field(..., min_length=6, max_length=256)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _b64url_encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    raw = str(value or "").strip()
    if not raw:
        raise ValueError("missing base64url value")
    return base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))


def _public_config() -> tuple[str, str]:
    rp_id = str(os.getenv("GSN_WEBAUTHN_RP_ID", "") or "").strip().lower()
    origin = str(os.getenv("GSN_WEBAUTHN_ORIGIN", "") or "").strip().rstrip("/")
    parsed = urlsplit(origin)
    dev_mode = str(os.getenv("GMFN_DEV_MODE", "") or "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    if not rp_id or not origin or not parsed.scheme or not parsed.hostname:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "passkey_not_configured", "message": "Passkeys are not configured for this GSN environment."},
        )
    if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "passkey_not_configured", "message": "Passkey origin must be an explicit site origin."},
        )
    if parsed.scheme != "https" and not (dev_mode and parsed.hostname in {"localhost", "127.0.0.1"}):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "passkey_not_configured", "message": "Passkeys require an HTTPS origin outside local development."},
        )
    origin_host = str(parsed.hostname or "").lower().rstrip(".")
    rp_host = rp_id.rstrip(".")
    if origin_host != rp_host and not origin_host.endswith(f".{rp_host}"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "passkey_not_configured", "message": "The passkey RP ID is not valid for the configured frontend origin."},
        )
    if not dev_mode:
        allowed_origins = {
            item.strip().rstrip("/")
            for item in str(os.getenv("GSN_WEBAUTHN_ALLOWED_ORIGINS", "") or "").split(",")
            if item.strip()
        }
        if origin not in allowed_origins:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={"code": "passkey_not_configured", "message": "Passkeys remain disabled until the exact HTTPS frontend origin is explicitly approved."},
            )
    return rp_id, origin


def _requester_hash(request: Request) -> str:
    secret = (
        str(os.getenv("GSN_WEBAUTHN_RATE_SECRET", "") or "").strip()
        or str(os.getenv("GMFN_SECRET_KEY", "") or "").strip()
        or str(os.getenv("SECRET_KEY", "") or "").strip()
    )
    if not secret:
        raise HTTPException(status_code=503, detail="Passkeys are not configured for this environment.")
    host = str(request.client.host if request.client else "unknown")
    agent = str(request.headers.get("user-agent", "") or "")[:240]
    return hmac.new(secret.encode("utf-8"), f"{host}|{agent}".encode("utf-8"), hashlib.sha256).hexdigest()


def _enforce_rate_limit(db: Session, request: Request) -> str:
    requester_hash = _requester_hash(request)
    cutoff = _now() - RATE_WINDOW
    recent = (
        db.query(WebAuthnChallenge.id)
        .filter(WebAuthnChallenge.requester_hash == requester_hash)
        .filter(WebAuthnChallenge.created_at >= cutoff)
        .count()
    )
    if recent >= RATE_LIMIT:
        raise HTTPException(status_code=429, detail="Passkey sign-in is temporarily rate limited. Try again shortly.")
    return requester_hash


def _require_recent_reverification(
    db: Session,
    user: User,
    *,
    access_token: str | None,
    reverification_token: str | None,
    consume: bool = False,
    allow_password_session: bool = False,
) -> WebAuthnChallenge:
    if is_user_activation_pending(user):
        raise HTTPException(status_code=403, detail={"code": "account_activation_pending", "message": "Activate this GSN account before adding a passkey."})
    profile = db.query(IdentityRecoveryProfile).filter(IdentityRecoveryProfile.user_id == int(user.id)).first()
    if profile and _as_utc(profile.locked_until) and _as_utc(profile.locked_until) > _now():
        raise HTTPException(status_code=423, detail={"code": "passkey_reverification_locked", "message": "Passkey changes are paused while recovery protection is locked."})
    continuity = (get_identity_risk_summary(db, user_id=int(user.id)) or {}).get("continuity") or {}
    if continuity.get("status") in {"protected_lock", "reverify_required"}:
        raise HTTPException(status_code=423, detail={"code": "passkey_identity_continuity_blocked", "message": "Passkey changes are paused until identity continuity is restored."})
    grant_row = require_passkey_reverification_grant(
        db,
        user=user,
        access_token=access_token,
        grant=reverification_token,
        consume=consume,
    )
    if grant_row.operation == PASSKEY_REVERIFICATION_OPERATION and not profile:
        raise HTTPException(status_code=403, detail={"code": "passkey_reverification_required", "message": "Verify your private recovery challenge before adding a passkey.", "next_action": "verify_private_recovery"})
    if grant_row.operation == PASSKEY_PASSWORD_SESSION_OPERATION and not allow_password_session:
        raise HTTPException(status_code=403, detail={"code": "passkey_reverification_required", "message": "This password-session grant is valid only for initial passkey enrolment."})
    return grant_row


def _require_enrollment_policy(db: Session, user: User) -> None:
    if is_user_activation_pending(user):
        raise HTTPException(status_code=403, detail={"code": "account_activation_pending", "message": "Activate this GSN account before adding a passkey."})
    profile = db.query(IdentityRecoveryProfile).filter(IdentityRecoveryProfile.user_id == int(user.id)).first()
    if profile and _as_utc(profile.locked_until) and _as_utc(profile.locked_until) > _now():
        raise HTTPException(status_code=423, detail={"code": "passkey_reverification_locked", "message": "Passkey changes are paused while recovery protection is locked."})
    continuity = (get_identity_risk_summary(db, user_id=int(user.id)) or {}).get("continuity") or {}
    if continuity.get("status") in {"protected_lock", "reverify_required"}:
        raise HTTPException(status_code=423, detail={"code": "passkey_identity_continuity_blocked", "message": "Passkey changes are paused until identity continuity is restored."})


def _active_passkey_exists(db: Session, user: User) -> bool:
    return (
        db.query(WebAuthnCredential.id)
        .filter(WebAuthnCredential.user_id == int(user.id))
        .filter(WebAuthnCredential.revoked_at.is_(None))
        .first()
        is not None
    )


def _lock_enrollment_account(db: Session, user: User, *, initial_enrollment: bool) -> None:
    db.query(User.id).filter(User.id == int(user.id)).with_for_update().one()
    if initial_enrollment and _active_passkey_exists(db, user):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "passkey_already_enrolled",
                "message": "This account already has a registered passkey.",
            },
        )


@router.get("/config")
def passkey_config() -> Dict[str, Any]:
    try:
        rp_id, origin = _public_config()
    except HTTPException:
        return {"ok": True, "available": False}
    return {"ok": True, "available": True, "rp_id": rp_id, "origin": origin}


def _require_fresh_password_session(access_token: str | None) -> None:
    try:
        claims = decode_token(str(access_token or ""))
        auth_method = str(claims.get("auth_method") or "")
        auth_time = int(claims.get("auth_time") or 0)
        session_id = str(claims.get("session_id") or "").strip()
    except Exception as exc:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "passkey_password_confirmation_required",
                "message": "Confirm your password before enabling a passkey.",
            },
        ) from exc
    age = _now().timestamp() - auth_time
    if not session_id or auth_method != "password" or age < 0 or age > PASSWORD_SESSION_MAX_AGE.total_seconds():
        raise HTTPException(
            status_code=403,
            detail={
                "code": "passkey_password_confirmation_required",
                "message": "Confirm your password before enabling a passkey.",
            },
        )


def _enrollment_grant_response(db: Session, user: User, access_token: str) -> Dict[str, Any]:
    if _active_passkey_exists(db, user):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "passkey_already_enrolled",
                "message": "This account already has a registered passkey.",
            },
        )
    grant = issue_passkey_password_session_grant(
        db,
        user=user,
        access_token=access_token,
    )
    return {
        "ok": True,
        "eligible": True,
        "passkey_reverification_token": grant,
        "passkey_reverification_expires_in_seconds": 300,
    }


@router.post("/enrollment/grant")
def issue_enrollment_grant(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
) -> Dict[str, Any]:
    _public_config()
    _require_enrollment_policy(db, current_user)
    _require_fresh_password_session(access_token)
    if not access_token:
        raise HTTPException(status_code=401, detail="An authenticated session is required for passkey enrollment.")
    return _enrollment_grant_response(db, current_user, access_token)


def _password_confirmation_requester(db: Session, request: Request, user: User) -> str:
    requester_hash = _requester_hash(request)
    cutoff = _now() - RATE_WINDOW
    db.query(User.id).filter(User.id == int(user.id)).with_for_update().one()
    recent_failures = (
        db.query(WebAuthnChallenge.id)
        .filter(WebAuthnChallenge.user_id == int(user.id))
        .filter(WebAuthnChallenge.operation == PASSWORD_CONFIRM_FAILURE_OPERATION)
        .filter(WebAuthnChallenge.created_at >= cutoff)
        .count()
    )
    if recent_failures >= PASSWORD_CONFIRM_FAILURE_LIMIT:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "passkey_password_confirmation_rate_limited",
                "message": "Too many password confirmation attempts. Try again shortly.",
            },
        )
    return requester_hash


def _record_password_confirmation_failure(db: Session, user: User, requester_hash: str) -> None:
    now = _now()
    db.add(
        WebAuthnChallenge(
            user_id=int(user.id),
            operation=PASSWORD_CONFIRM_FAILURE_OPERATION,
            challenge_hash=hashlib.sha256(secrets.token_bytes(32)).hexdigest(),
            requester_hash=requester_hash,
            expires_at=now + RATE_WINDOW,
            created_at=now,
        )
    )
    db.commit()


@router.post("/enrollment/confirm-password")
def confirm_enrollment_password(
    payload: PasskeyPasswordConfirmIn,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
) -> Dict[str, Any]:
    _public_config()
    _require_enrollment_policy(db, current_user)
    if not access_token:
        raise HTTPException(status_code=401, detail="An authenticated session is required for passkey enrollment.")
    requester_hash = _password_confirmation_requester(db, request, current_user)
    if not verify_password(payload.password, str(current_user.hashed_password or "")):
        _record_password_confirmation_failure(db, current_user, requester_hash)
        raise HTTPException(
            status_code=401,
            detail={
                "code": "passkey_password_confirmation_failed",
                "message": "Password confirmation did not match.",
            },
        )
    return _enrollment_grant_response(db, current_user, access_token)


def _create_challenge(db: Session, *, user_id: Optional[int], operation: str, requester_hash: str) -> tuple[bytes, WebAuthnChallenge]:
    challenge = secrets.token_bytes(32)
    now = _now()
    row = WebAuthnChallenge(
        user_id=user_id,
        operation=operation,
        challenge_hash=hashlib.sha256(challenge).hexdigest(),
        requester_hash=requester_hash,
        expires_at=now + CHALLENGE_TTL,
        created_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return challenge, row


def _consume_challenge(db: Session, *, challenge: bytes, operation: str) -> WebAuthnChallenge:
    now = _now()
    challenge_hash = hashlib.sha256(challenge).hexdigest()
    row = (
        db.query(WebAuthnChallenge)
        .filter(WebAuthnChallenge.challenge_hash == challenge_hash)
        .filter(WebAuthnChallenge.operation == operation)
        .with_for_update()
        .first()
    )
    expires_at = _as_utc(row.expires_at) if row else None
    if not row or row.used_at or not expires_at or expires_at < now:
        raise HTTPException(status_code=401, detail="Passkey request is invalid or has expired.")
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
        raise HTTPException(status_code=401, detail="Passkey request is invalid or has already been used.")
    db.commit()
    db.refresh(row)
    return row


def _credential_id_from_payload(payload: Dict[str, Any]) -> bytes:
    return _b64url_decode(str(payload.get("rawId") or payload.get("id") or ""))


def _challenge_from_payload(payload: Dict[str, Any]) -> bytes:
    response = payload.get("response") if isinstance(payload.get("response"), dict) else {}
    encoded_client_data = str(response.get("clientDataJSON") or payload.get("clientDataJSON") or "")
    client_data = json.loads(_b64url_decode(encoded_client_data).decode("utf-8"))
    return _b64url_decode(str(client_data.get("challenge") or ""))


def _credential_view(row: WebAuthnCredential) -> Dict[str, Any]:
    return {
        "id": int(row.id),
        "label": row.label or "Passkey",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
    }


@router.get("")
def list_passkeys(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    rows = (
        db.query(WebAuthnCredential)
        .filter(WebAuthnCredential.user_id == int(current_user.id))
        .filter(WebAuthnCredential.revoked_at.is_(None))
        .order_by(WebAuthnCredential.created_at.desc())
        .all()
    )
    return {"ok": True, "passkeys": [_credential_view(row) for row in rows]}


@router.post("/registration/options")
def registration_options(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
    reverification_token: str | None = Header(default=None, alias="X-GSN-Passkey-Reverification"),
) -> Dict[str, Any]:
    rp_id, _ = _public_config()
    _require_recent_reverification(
        db,
        current_user,
        access_token=access_token,
        reverification_token=reverification_token,
        allow_password_session=True,
    )
    requester_hash = _enforce_rate_limit(db, request)
    active = (
        db.query(WebAuthnCredential)
        .filter(WebAuthnCredential.user_id == int(current_user.id))
        .filter(WebAuthnCredential.revoked_at.is_(None))
        .all()
    )
    challenge, _ = _create_challenge(db, user_id=int(current_user.id), operation="registration", requester_hash=requester_hash)
    options = generate_registration_options(
        rp_id=rp_id,
        rp_name="Global Support Network",
        user_id=hashlib.sha256(f"gsn-user:{int(current_user.id)}".encode()).digest(),
        user_name=str(current_user.email),
        user_display_name=str(getattr(current_user, "display_name", None) or current_user.email),
        challenge=challenge,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            require_resident_key=True,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=[PublicKeyCredentialDescriptor(id=row.credential_id) for row in active],
    )
    return json.loads(options_to_json(options))


@router.post("/registration/verify")
def registration_verify(
    payload: PasskeyRegistrationFinishIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
    reverification_token: str | None = Header(default=None, alias="X-GSN-Passkey-Reverification"),
) -> Dict[str, Any]:
    rp_id, origin = _public_config()
    grant_row = _require_recent_reverification(
        db,
        current_user,
        access_token=access_token,
        reverification_token=reverification_token,
        allow_password_session=True,
    )
    try:
        challenge = _challenge_from_payload(payload.credential)
        row = _consume_challenge(db, challenge=challenge, operation="registration")
        if row.user_id != int(current_user.id):
            raise HTTPException(status_code=401, detail="Passkey request is invalid.")
        verified = verify_registration_response(
            credential=payload.credential,
            expected_challenge=challenge,
            expected_rp_id=rp_id,
            expected_origin=origin,
            require_user_verification=True,
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Passkey could not be verified.")

    try:
        _lock_enrollment_account(
            db,
            current_user,
            initial_enrollment=grant_row.operation == PASSKEY_PASSWORD_SESSION_OPERATION,
        )
    except HTTPException as exc:
        if exc.status_code == 409:
            _require_recent_reverification(
                db,
                current_user,
                access_token=access_token,
                reverification_token=reverification_token,
                consume=True,
                allow_password_session=True,
            )
        raise

    credential = WebAuthnCredential(
        user_id=int(current_user.id),
        credential_id=verified.credential_id,
        public_key=verified.credential_public_key,
        sign_count=int(verified.sign_count),
        label=(str(payload.label or "").strip() or "Passkey")[:80],
        created_at=_now(),
    )
    db.add(credential)
    try:
        _require_recent_reverification(db, current_user, access_token=access_token, reverification_token=reverification_token, consume=True, allow_password_session=True)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="That passkey is already registered.")
    db.refresh(credential)
    return {"ok": True, "passkey": _credential_view(credential)}


@router.delete("/{passkey_id}")
def revoke_passkey(
    passkey_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
    reverification_token: str | None = Header(default=None, alias="X-GSN-Passkey-Reverification"),
) -> Dict[str, Any]:
    _require_recent_reverification(db, current_user, access_token=access_token, reverification_token=reverification_token)
    row = (
        db.query(WebAuthnCredential)
        .filter(WebAuthnCredential.id == int(passkey_id), WebAuthnCredential.user_id == int(current_user.id))
        .filter(WebAuthnCredential.revoked_at.is_(None))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Passkey not found.")
    row.revoked_at = _now()
    db.add(row)
    _require_recent_reverification(db, current_user, access_token=access_token, reverification_token=reverification_token, consume=True)
    db.commit()
    return {"ok": True, "removed": True}


@router.post("/authentication/options")
def authentication_options(request: Request, db: Session = Depends(get_db)) -> Dict[str, Any]:
    rp_id, _ = _public_config()
    requester_hash = _enforce_rate_limit(db, request)
    challenge, _ = _create_challenge(db, user_id=None, operation="authentication", requester_hash=requester_hash)
    options = generate_authentication_options(
        rp_id=rp_id,
        challenge=challenge,
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    return json.loads(options_to_json(options))


@router.post("/authentication/verify")
def authentication_verify(
    payload: PasskeyAuthenticationFinishIn,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    rp_id, origin = _public_config()
    try:
        challenge = _challenge_from_payload(payload.credential)
        challenge_row = _consume_challenge(db, challenge=challenge, operation="authentication")
        credential_id = _credential_id_from_payload(payload.credential)
        credential = (
            db.query(WebAuthnCredential)
            .filter(WebAuthnCredential.credential_id == credential_id)
            .filter(WebAuthnCredential.revoked_at.is_(None))
            .with_for_update()
            .first()
        )
        if not credential:
            raise HTTPException(status_code=401, detail="Passkey sign-in failed.")
        verified = verify_authentication_response(
            credential=payload.credential,
            expected_challenge=challenge,
            expected_rp_id=rp_id,
            expected_origin=origin,
            credential_public_key=credential.public_key,
            credential_current_sign_count=int(credential.sign_count or 0),
            require_user_verification=True,
        )
        new_count = int(verified.new_sign_count)
        if new_count and new_count <= int(credential.sign_count or 0):
            raise HTTPException(status_code=401, detail="Passkey sign-in failed.")
        credential.sign_count = max(int(credential.sign_count or 0), new_count)
        credential.last_used_at = _now()
        db.add(credential)
        db.commit()
        user = db.query(User).filter(User.id == int(credential.user_id)).first()
        if not user or is_user_activation_pending(user):
            raise HTTPException(status_code=401, detail="Passkey sign-in failed.")
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=401, detail="Passkey sign-in failed.")

    return {
        "access_token": create_access_token(data={"sub": user.email}),
        "token_type": "bearer",
        "gmfn_id": getattr(user, "gmfn_id", None),
    }
