from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hmac
import hashlib
import os
import secrets
from urllib.parse import quote

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db.models import (
    MarketplacePublicDiscoveryEnquiry,
    MarketplacePublicDiscoveryGuestMessage,
    User,
)
from app.db.notification_models import PublicGuestWebPushSubscription


GUEST_ACCESS_LIFETIME = timedelta(days=14)
GUEST_MESSAGE_RETENTION = timedelta(days=90)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def token_digest(token: str) -> str:
    return hashlib.sha256(str(token or "").encode("utf-8")).hexdigest()


def issue_guest_access(
    enquiry: MarketplacePublicDiscoveryEnquiry,
    *,
    now: datetime | None = None,
    db: Session | None = None,
) -> str:
    previous_digest = enquiry.guest_token_digest
    if previous_digest and db is not None and enquiry.id is not None:
        db.query(PublicGuestWebPushSubscription).filter(
            PublicGuestWebPushSubscription.enquiry_id == int(enquiry.id),
            PublicGuestWebPushSubscription.guest_token_digest == previous_digest,
        ).update(
            {"is_active": False, "updated_at": _now()},
            synchronize_session=False,
        )
    raw_token = secrets.token_urlsafe(32)
    issued_at = now or _now()
    enquiry.guest_token_digest = token_digest(raw_token)
    enquiry.guest_token_expires_at = issued_at + GUEST_ACCESS_LIFETIME
    enquiry.guest_token_revoked_at = None
    return raw_token


def issue_idempotent_guest_access(
    enquiry: MarketplacePublicDiscoveryEnquiry,
    *,
    retry_key: str,
    now: datetime | None = None,
    db: Session | None = None,
) -> str:
    """Issue a stable guest token for one durable public-demand retry key."""

    if enquiry.claimed_user_id is not None or enquiry.conversation_request_id is not None:
        raise RuntimeError("A claimed guest enquiry cannot receive another guest link.")

    secret = str(
        os.getenv("GMFN_SECRET_KEY")
        or os.getenv("SECRET_KEY")
        or ("gmfn-test-signing-key" if os.getenv("PYTEST_RUNNING") == "1" else "")
    ).strip()
    if not secret:
        raise RuntimeError("A signing secret is required for retryable guest links.")
    message = f"public-discovery:{retry_key}:{enquiry.public_id}".encode("utf-8")
    raw_token = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), message, hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")
    now_value = now or _now()
    if enquiry.guest_token_revoked_at is not None:
        raise RuntimeError("A revoked guest enquiry cannot receive another guest link.")
    if (
        enquiry.guest_token_expires_at is not None
        and (_aware(enquiry.guest_token_expires_at) or now_value) <= now_value
    ):
        raise RuntimeError("An expired guest enquiry cannot receive another guest link.")
    if (
        enquiry.guest_token_digest == token_digest(raw_token)
        and enquiry.guest_token_expires_at is not None
        and _aware(enquiry.guest_token_expires_at) > now_value
    ):
        return raw_token
    previous_digest = enquiry.guest_token_digest
    if previous_digest and db is not None and enquiry.id is not None:
        db.query(PublicGuestWebPushSubscription).filter(
            PublicGuestWebPushSubscription.enquiry_id == int(enquiry.id),
            PublicGuestWebPushSubscription.guest_token_digest == previous_digest,
        ).update(
            {"is_active": False, "updated_at": _now()},
            synchronize_session=False,
        )
    enquiry.guest_token_digest = token_digest(raw_token)
    enquiry.guest_token_expires_at = now_value + GUEST_ACCESS_LIFETIME
    enquiry.guest_token_revoked_at = None
    return raw_token


def rotate_guest_access(
    enquiry: MarketplacePublicDiscoveryEnquiry,
    *,
    now: datetime | None = None,
    db: Session | None = None,
) -> str:
    """Rotate a still-authorised guest link without widening its scope."""

    return issue_guest_access(enquiry, now=now, db=db)


def guest_access_path(public_id: str, token: str) -> str:
    return f"/guest-enquiry/{quote(str(public_id), safe='')}#token={quote(token, safe='')}"


def require_guest_enquiry(
    db: Session,
    *,
    public_id: str,
    token: str,
) -> MarketplacePublicDiscoveryEnquiry:
    raw_token = str(token or "").strip()
    if not raw_token or len(raw_token) > 256:
        raise HTTPException(status_code=404, detail="Guest enquiry not found.")

    enquiry = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(
            MarketplacePublicDiscoveryEnquiry.public_id == str(public_id or "").strip(),
            MarketplacePublicDiscoveryEnquiry.guest_token_digest == token_digest(raw_token),
        )
        .first()
    )
    now = _now()
    if (
        enquiry is None
        or enquiry.guest_token_revoked_at is not None
        or enquiry.guest_token_expires_at is None
        or (_aware(enquiry.guest_token_expires_at) or now) <= now
    ):
        raise HTTPException(status_code=410, detail="This guest enquiry link has expired or been revoked.")
    return enquiry


def user_contact_matches_guest_enquiry(
    user: User,
    enquiry: MarketplacePublicDiscoveryEnquiry,
) -> bool:
    if getattr(user, "phone_verified_at", None) is None:
        return False
    provided_digits = "".join(ch for ch in str(enquiry.buyer_contact or "") if ch.isdigit())
    account_digits = "".join(ch for ch in str(getattr(user, "phone_e164", None) or "") if ch.isdigit())
    if not provided_digits or not account_digits:
        return False
    return provided_digits == account_digits or (
        len(provided_digits) >= 10
        and len(account_digits) >= 10
        and provided_digits[-10:] == account_digits[-10:]
    )


def purge_expired_guest_continuity(
    db: Session,
    *,
    now: datetime | None = None,
    limit: int = 100,
) -> dict[str, int]:
    """Redact unclaimed guest PII and delete its short-lived message bridge."""

    cutoff = (now or _now()) - GUEST_MESSAGE_RETENTION
    rows = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(
            MarketplacePublicDiscoveryEnquiry.claimed_user_id.is_(None),
            MarketplacePublicDiscoveryEnquiry.conversation_request_id.is_(None),
            MarketplacePublicDiscoveryEnquiry.created_at <= cutoff,
        )
        .order_by(MarketplacePublicDiscoveryEnquiry.id.asc())
        .limit(max(1, min(int(limit), 500)))
        .all()
    )
    messages_deleted = 0
    enquiries_redacted = 0
    for enquiry in rows:
        messages_deleted += (
            db.query(MarketplacePublicDiscoveryGuestMessage)
            .filter(MarketplacePublicDiscoveryGuestMessage.enquiry_id == int(enquiry.id))
            .delete(synchronize_session=False)
        )
        enquiry.buyer_name = "[retained without buyer identity]"
        enquiry.buyer_contact = "[retained without buyer contact]"
        enquiry.buyer_area = "[retained without buyer area]"
        enquiry.message = None
        enquiry.guest_token_digest = None
        enquiry.guest_token_expires_at = None
        enquiry.guest_token_revoked_at = now or _now()
        enquiry.status = "closed"
        db.query(PublicGuestWebPushSubscription).filter(
            PublicGuestWebPushSubscription.enquiry_id == int(enquiry.id)
        ).delete(synchronize_session=False)
        enquiries_redacted += 1
    if rows:
        db.commit()
    return {
        "enquiries_redacted": enquiries_redacted,
        "messages_deleted": int(messages_deleted),
    }
