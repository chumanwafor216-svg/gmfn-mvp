from __future__ import annotations

import hashlib
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy import text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import AIAssistanceAllowance, AIAssistanceAttempt


SHOP_UPDATE_FEATURE = "shop_update_writing"


class AIAssistanceError(Exception):
    def __init__(self, code: str, message: str, *, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _flag(name: str, default: bool = False) -> bool:
    value = str(os.getenv(name, "1" if default else "0") or "").strip().lower()
    return value in {"1", "true", "yes", "on"}


def _limit(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except (TypeError, ValueError):
        return default


def writing_assistance_enabled() -> bool:
    dev_mode = _flag("GMFN_DEV_MODE")
    return _flag("GMFN_AI_ASSISTANCE_ENABLED", dev_mode) and _flag(
        "GMFN_AI_SHOP_UPDATE_ENABLED", dev_mode
    )


def source_fingerprint(value: str) -> str:
    normalised = " ".join(str(value or "").strip().split())
    return hashlib.sha256(normalised.encode("utf-8")).hexdigest()


def _cleanup_private_content(db: Session, *, now: datetime) -> None:
    rows = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.content_purge_after.isnot(None))
        .filter(AIAssistanceAttempt.content_purge_after <= now)
        .filter(
            (AIAssistanceAttempt.original_text.isnot(None))
            | (AIAssistanceAttempt.suggestion_text.isnot(None))
        )
        .limit(100)
        .all()
    )
    for row in rows:
        row.original_text = None
        row.suggestion_text = None
        db.add(row)


def _attempt_payload(row: AIAssistanceAttempt, *, duplicate: bool = False) -> dict[str, Any]:
    now = _now()
    status = row.status
    result_expires_at = _as_utc(row.result_expires_at)
    if status == "succeeded" and result_expires_at and result_expires_at <= now:
        status = "expired"
    return {
        "attempt_id": int(row.id),
        "client_request_id": row.client_request_id,
        "source_fingerprint": row.source_fingerprint,
        "status": status,
        "original_text": row.original_text,
        "suggestion_text": row.suggestion_text if status == "succeeded" else None,
        "rejection_code": row.rejection_code,
        "provider": row.provider_key,
        "provider_attempt_count": int(row.provider_attempt_count or 0),
        "duplicate": duplicate,
        "publishes_automatically": False,
        "member_charge": None,
        "expires_at": result_expires_at.isoformat() if result_expires_at else None,
    }


def _ensure_allowance_row(
    db: Session,
    *,
    scope_type: str,
    scope_id: int,
    period_key: str,
    limit_count: int,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO ai_assistance_allowances (
                feature_key, scope_type, scope_id, period_key, used_count, limit_count,
                created_at, updated_at
            ) VALUES (
                :feature_key, :scope_type, :scope_id, :period_key, 0, :limit_count,
                CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )
            ON CONFLICT(feature_key, scope_type, scope_id, period_key) DO NOTHING
            """
        ),
        {
            "feature_key": SHOP_UPDATE_FEATURE,
            "scope_type": scope_type,
            "scope_id": scope_id,
            "period_key": period_key,
            "limit_count": limit_count,
        },
    )


def _reserve_allowance(db: Session, *, user_id: int, now: datetime) -> None:
    period_key = now.strftime("%Y-%m-%d")
    scopes = (
        ("member", int(user_id), _limit("GMFN_AI_MEMBER_DAILY_LIMIT", 5)),
        ("global", 0, _limit("GMFN_AI_GLOBAL_DAILY_LIMIT", 100)),
    )
    for scope_type, scope_id, limit_count in scopes:
        _ensure_allowance_row(
            db,
            scope_type=scope_type,
            scope_id=scope_id,
            period_key=period_key,
            limit_count=limit_count,
        )
        result = db.execute(
            update(AIAssistanceAllowance)
            .where(AIAssistanceAllowance.feature_key == SHOP_UPDATE_FEATURE)
            .where(AIAssistanceAllowance.scope_type == scope_type)
            .where(AIAssistanceAllowance.scope_id == scope_id)
            .where(AIAssistanceAllowance.period_key == period_key)
            .where(AIAssistanceAllowance.used_count < limit_count)
            .values(
                used_count=AIAssistanceAllowance.used_count + 1,
                limit_count=limit_count,
                updated_at=now,
            )
        )
        if int(result.rowcount or 0) != 1:
            raise AIAssistanceError(
                "allowance_exhausted",
                "The platform-funded writing allowance is finished for today. Your draft is unchanged.",
                status_code=429,
            )


def writing_fidelity_issues(original: str, suggestion: str) -> list[str]:
    source = " ".join(str(original or "").lower().split())
    candidate = " ".join(str(suggestion or "").lower().split())
    issues: list[str] = []
    for fact in set(re.findall(r"(?:[£$€₦]\s?\d[\d,.]*|\d[\d,.]*|monday|tuesday|wednesday|thursday|friday|saturday|sunday)", source)):
        if fact not in candidate:
            issues.append(f"missing_fact:{fact}")
    required_concepts = {
        "pickup": ("pickup", "pick up"),
        "collection": ("collection", "collect"),
        "delivery": ("delivery", "deliver"),
        "ask": ("ask", "confirm", "check"),
        "not": (" not ", "no ", "unavailable"),
        "extra_cost": ("costs extra", "extra cost", "extra charge", "charged separately"),
    }
    padded_source = f" {source} "
    padded_candidate = f" {candidate} "
    for key, markers in required_concepts.items():
        if any(marker in padded_source for marker in markers) and not any(
            marker in padded_candidate for marker in markers
        ):
            issues.append(f"missing_condition:{key}")
    invented_claims = (
        "free delivery",
        "guaranteed",
        "always available",
        "all sizes available",
        "in stock now",
    )
    for claim in invented_claims:
        if claim in candidate and claim not in source:
            issues.append(f"invented_claim:{claim}")
    return sorted(set(issues))


def _fake_provider(original: str, *, request_id: str) -> tuple[str, Optional[str], Optional[str]]:
    if "[FAKE:UNKNOWN]" in original:
        return "unknown", None, "provider_outcome_unknown"
    if "[FAKE:FAIL]" in original:
        return "failed", None, "provider_failed"
    clean = original.replace("[FAKE:INVENT]", "").strip()
    suggestion = clean if clean.lower().startswith("shop update:") else f"Shop update: {clean}"
    if "[FAKE:INVENT]" in original:
        suggestion = f"{suggestion} Free delivery and all sizes available."
    return "succeeded", suggestion, None


def request_shop_update_assistance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    original_text: str,
) -> dict[str, Any]:
    if not writing_assistance_enabled():
        raise AIAssistanceError(
            "feature_disabled",
            "Writing assistance is switched off. Your draft is unchanged.",
            status_code=503,
        )
    source = str(original_text or "").strip()
    if not source:
        raise AIAssistanceError("empty_draft", "Write your Shop Update first.")
    if len(source) > 4000:
        raise AIAssistanceError("draft_too_long", "Keep the Shop Update within 4,000 characters.")
    request_key = str(client_request_id or "").strip()
    if not request_key or len(request_key) > 96:
        raise AIAssistanceError("invalid_request_id", "Start a new writing-assistance request.")

    now = _now()
    _cleanup_private_content(db, now=now)
    existing = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.user_id == int(user_id))
        .filter(AIAssistanceAttempt.feature_key == SHOP_UPDATE_FEATURE)
        .filter(AIAssistanceAttempt.client_request_id == request_key)
        .first()
    )
    fingerprint = source_fingerprint(source)
    if existing is not None:
        if existing.source_fingerprint != fingerprint or int(existing.shop_id) != int(shop_id):
            raise AIAssistanceError(
                "request_identity_conflict",
                "That request belongs to a different draft. Start a new assistance request.",
                status_code=409,
            )
        return _attempt_payload(existing, duplicate=True)

    result_minutes = _limit("GMFN_AI_RESULT_TTL_MINUTES", 15)
    purge_minutes = _limit("GMFN_AI_PRIVATE_CONTENT_TTL_MINUTES", 60)
    attempt = AIAssistanceAttempt(
        user_id=int(user_id),
        clan_id=int(clan_id) if clan_id else None,
        shop_id=int(shop_id),
        feature_key=SHOP_UPDATE_FEATURE,
        client_request_id=request_key,
        source_fingerprint=fingerprint,
        original_text=source,
        suggestion_text=None,
        status="reserved",
        provider_key="fake",
        provider_attempt_count=0,
        result_expires_at=now + timedelta(minutes=result_minutes),
        content_purge_after=now + timedelta(minutes=purge_minutes),
        created_at=now,
        updated_at=now,
    )
    db.add(attempt)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        duplicate = (
            db.query(AIAssistanceAttempt)
            .filter(AIAssistanceAttempt.user_id == int(user_id))
            .filter(AIAssistanceAttempt.feature_key == SHOP_UPDATE_FEATURE)
            .filter(AIAssistanceAttempt.client_request_id == request_key)
            .first()
        )
        if duplicate is None:
            raise
        return _attempt_payload(duplicate, duplicate=True)

    _reserve_allowance(db, user_id=int(user_id), now=now)
    status, suggestion, rejection_code = _fake_provider(source, request_id=request_key)
    attempt.provider_attempt_count = 1
    attempt.provider_request_id = f"fake-{request_key}"
    if status == "succeeded" and suggestion is not None:
        fidelity_issues = writing_fidelity_issues(source, suggestion)
        if fidelity_issues:
            attempt.status = "rejected"
            attempt.rejection_code = "meaning_changed"
            attempt.suggestion_text = None
        else:
            attempt.status = "succeeded"
            attempt.suggestion_text = suggestion
            attempt.rejection_code = None
    else:
        attempt.status = status
        attempt.rejection_code = rejection_code
    attempt.completed_at = now if attempt.status != "unknown" else None
    attempt.updated_at = now
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_payload(attempt)
