from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_UP
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.db.pipeline_credit_models import (
    PipelineCreditServiceSpendOrder,
    PipelineCreditServiceVersion,
    PipelineCreditStorageLease,
)
from app.services.storage_service import (
    StorageServiceError,
    create_paid_presigned_upload,
    create_presigned_download,
    build_storage_reference,
    delete_r2_object,
    generate_object_key,
    head_r2_object,
)


STORAGE_SERVICE_CODE = "storage.retained_file"
STORAGE_MAX_SIZE_BYTES = 10 * 1024 * 1024 * 1024
STORAGE_MIN_RETENTION_DAYS = 1
STORAGE_MAX_RETENTION_DAYS = 3650
STORAGE_UPLOAD_PERMIT_MINUTES = 15
STORAGE_CREDIT_QUANT = Decimal("0.01")
STORAGE_RATE_QUANT = Decimal("0.00000001")


class StorageRetentionError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _clean(value: Any, default: str = "") -> str:
    text = str(value or "").strip()
    return text if text else default


def _positive_decimal(value: Any, *, field: str, allow_zero: bool = False) -> Decimal:
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise StorageRetentionError("storage_pricing_not_configured", f"{field} must be numeric") from exc
    if parsed < 0 or (parsed == 0 and not allow_zero):
        raise StorageRetentionError("storage_pricing_not_configured", f"{field} must be greater than zero")
    return parsed


def _terms(service: PipelineCreditServiceVersion) -> dict[str, Any]:
    try:
        parsed = json.loads(service.terms_json or "{}")
    except (TypeError, ValueError):
        parsed = {}
    if not isinstance(parsed, dict):
        return {}
    nested = parsed.get("storage_pricing")
    return nested if isinstance(nested, dict) else parsed


def validate_storage_context(context: dict[str, Any]) -> dict[str, Any]:
    try:
        size_bytes = int(context.get("size_bytes") or 0)
    except (TypeError, ValueError) as exc:
        raise StorageRetentionError("invalid_storage_size", "size_bytes must be an integer") from exc
    try:
        retention_days = int(context.get("retention_days") or 0)
    except (TypeError, ValueError) as exc:
        raise StorageRetentionError("invalid_retention_period", "retention_days must be an integer") from exc
    filename = _clean(context.get("filename"))
    content_type = _clean(context.get("content_type"), "application/octet-stream").lower()
    media_type = _clean(context.get("media_type"), "file").lower()
    if size_bytes < 1 or size_bytes > STORAGE_MAX_SIZE_BYTES:
        raise StorageRetentionError(
            "invalid_storage_size",
            f"size_bytes must be between 1 and {STORAGE_MAX_SIZE_BYTES} bytes",
        )
    if retention_days < STORAGE_MIN_RETENTION_DAYS or retention_days > STORAGE_MAX_RETENTION_DAYS:
        raise StorageRetentionError(
            "invalid_retention_period",
            f"retention_days must be between {STORAGE_MIN_RETENTION_DAYS} and {STORAGE_MAX_RETENTION_DAYS}",
        )
    if not filename or len(filename) > 255:
        raise StorageRetentionError("invalid_storage_filename", "filename is required and must be at most 255 characters")
    if media_type not in {"image", "video", "audio", "file"}:
        raise StorageRetentionError("invalid_storage_media_type", "media_type must be image, video, audio, or file")
    if not content_type or len(content_type) > 120:
        raise StorageRetentionError("invalid_storage_content_type", "content_type is required and must be at most 120 characters")
    clan_id = int(context.get("clan_id") or 0) or None
    return {
        "filename": filename,
        "content_type": content_type,
        "media_type": media_type,
        "size_bytes": size_bytes,
        "retention_days": retention_days,
        "clan_id": clan_id,
    }


def storage_pricing_for_service(
    service: PipelineCreditServiceVersion,
    context: dict[str, Any],
) -> dict[str, str]:
    if str(service.pricing_mode or "").strip().lower() != "storage_byte_retention":
        raise StorageRetentionError(
            "storage_pricing_not_configured",
            "Storage requires an operator-configured byte-and-retention price version",
        )
    safe_context = validate_storage_context(context)
    terms = _terms(service)
    storage_rate = _positive_decimal(
        terms.get("storage_rate_per_gib_day"),
        field="storage_rate_per_gib_day",
        allow_zero=True,
    )
    operation_cost = _positive_decimal(
        terms.get("provider_operation_cost"),
        field="provider_operation_cost",
        allow_zero=True,
    )
    margin_percent = _positive_decimal(
        terms.get("margin_percent"),
        field="margin_percent",
        allow_zero=True,
    )
    minimum_cost = _positive_decimal(
        terms.get("minimum_credit_cost", service.credit_cost),
        field="minimum_credit_cost",
        allow_zero=False,
    )
    if storage_rate == 0 and operation_cost == 0:
        raise StorageRetentionError(
            "storage_pricing_not_configured",
            "Storage pricing needs a positive storage rate or provider operation cost",
        )
    storage_cost = (
        Decimal(safe_context["size_bytes"])
        / Decimal(1024**3)
        * Decimal(safe_context["retention_days"])
        * storage_rate
    )
    subtotal = storage_cost + operation_cost
    total = (subtotal * (Decimal("1") + margin_percent / Decimal("100"))).quantize(
        STORAGE_CREDIT_QUANT,
        rounding=ROUND_UP,
    )
    total = max(total, minimum_cost.quantize(STORAGE_CREDIT_QUANT, rounding=ROUND_UP))
    return {
        "storage_rate_per_gib_day": f"{storage_rate.quantize(STORAGE_RATE_QUANT):f}",
        "provider_operation_cost": f"{operation_cost.quantize(STORAGE_CREDIT_QUANT):.2f}",
        "margin_percent": f"{margin_percent.quantize(Decimal('0.01')):.2f}",
        "storage_cost": f"{storage_cost.quantize(STORAGE_CREDIT_QUANT, rounding=ROUND_UP):.2f}",
        "subtotal": f"{subtotal.quantize(STORAGE_CREDIT_QUANT, rounding=ROUND_UP):.2f}",
        "minimum_credit_cost": f"{minimum_cost.quantize(STORAGE_CREDIT_QUANT):.2f}",
        "total_credit_cost": f"{total:.2f}",
    }


def activate_storage_lease_after_spend(
    db: Session,
    *,
    order: PipelineCreditServiceSpendOrder,
    actor_user_id: int,
    service: PipelineCreditServiceVersion,
    context: dict[str, Any],
    charged_credit_cost: Decimal,
) -> dict[str, Any]:
    existing = (
        db.query(PipelineCreditStorageLease)
        .filter(PipelineCreditStorageLease.spend_order_id == int(order.id))
        .first()
    )
    if existing:
        return storage_lease_out(existing)

    safe_context = validate_storage_context(context)
    object_key = generate_object_key(
        f"marketplace/retained/{int(actor_user_id)}",
        safe_context["filename"],
    )
    upload_expires_at = _now() + timedelta(minutes=STORAGE_UPLOAD_PERMIT_MINUTES)
    lease = PipelineCreditStorageLease(
        quote_id=int(order.quote_id),
        spend_order_id=int(order.id),
        account_id=int(order.account_id),
        owner_user_id=int(actor_user_id),
        clan_id=safe_context["clan_id"],
        filename=safe_context["filename"],
        content_type=safe_context["content_type"],
        media_type=safe_context["media_type"],
        object_key=object_key,
        requested_size_bytes=int(safe_context["size_bytes"]),
        actual_size_bytes=None,
        retention_days=int(safe_context["retention_days"]),
        quoted_credit_cost=Decimal(str(charged_credit_cost)).quantize(STORAGE_CREDIT_QUANT),
        status="upload_authorized",
        upload_expires_at=upload_expires_at,
        uploaded_at=None,
        expires_at=None,
        last_error=None,
        created_at=_now(),
        updated_at=_now(),
    )
    db.add(lease)
    db.flush()
    try:
        permit = create_paid_presigned_upload(
            object_key=object_key,
            content_type=safe_context["content_type"],
            expires=STORAGE_UPLOAD_PERMIT_MINUTES * 60,
        )
    except StorageServiceError as exc:
        raise StorageRetentionError("storage_unavailable", str(exc)) from exc
    return {
        "lease_id": int(lease.id),
        "status": lease.status,
        "object_key": lease.object_key,
        "upload_url": permit["upload_url"],
        "upload_expires_at": lease.upload_expires_at.isoformat(),
        "retention_days": int(lease.retention_days),
        "expires_at": None,
        "access_path": f"/marketplace/media/storage/leases/{int(lease.id)}/access",
        "quoted_credit_cost": f"{lease.quoted_credit_cost:.2f}",
        "boundary": "Pipeline Credits were debited before this temporary upload permit was issued. Retention starts only after server-side R2 completion verification.",
    }


def storage_lease_out(lease: PipelineCreditStorageLease) -> dict[str, Any]:
    return {
        "lease_id": int(lease.id),
        "status": lease.status,
        "filename": lease.filename,
        "content_type": lease.content_type,
        "media_type": lease.media_type,
        "object_key": lease.object_key,
        "requested_size_bytes": int(lease.requested_size_bytes),
        "actual_size_bytes": int(lease.actual_size_bytes) if lease.actual_size_bytes is not None else None,
        "retention_days": int(lease.retention_days),
        "quoted_credit_cost": f"{Decimal(str(lease.quoted_credit_cost)).quantize(STORAGE_CREDIT_QUANT):.2f}",
        "upload_expires_at": lease.upload_expires_at.isoformat() if lease.upload_expires_at else None,
        "uploaded_at": lease.uploaded_at.isoformat() if lease.uploaded_at else None,
        "expires_at": lease.expires_at.isoformat() if lease.expires_at else None,
        "access_path": f"/marketplace/media/storage/leases/{int(lease.id)}/access",
        "boundary": "The stored object is served only through a short-lived read permit while the lease is active. Expiry cleanup removes the R2 object.",
    }


def complete_storage_lease(
    db: Session,
    *,
    lease: PipelineCreditStorageLease,
    actor_user_id: int,
) -> dict[str, Any]:
    if int(lease.owner_user_id) != int(actor_user_id):
        raise StorageRetentionError("storage_lease_forbidden", "Only the storage purchaser can complete this upload")
    if lease.status == "uploaded":
        return storage_lease_out(lease)
    if lease.status != "upload_authorized":
        raise StorageRetentionError("storage_lease_unavailable", "This storage upload permit is no longer active")
    upload_expires_at = _aware(lease.upload_expires_at)
    if upload_expires_at is None or upload_expires_at <= _now():
        lease.status = "upload_expired"
        lease.last_error = "The temporary upload permit expired before completion."
        lease.updated_at = _now()
        db.add(lease)
        db.commit()
        raise StorageRetentionError("storage_upload_expired", lease.last_error)
    try:
        metadata = head_r2_object(object_key=lease.object_key)
    except StorageServiceError as exc:
        raise StorageRetentionError("storage_object_not_found", str(exc)) from exc
    actual_size = int(metadata.get("content_length") or 0)
    if actual_size < 1 or actual_size > int(lease.requested_size_bytes):
        try:
            delete_r2_object(object_key=lease.object_key)
        except StorageServiceError:
            pass
        lease.status = "rejected"
        lease.last_error = "The uploaded object is empty or larger than the paid storage allowance."
        lease.updated_at = _now()
        db.add(lease)
        db.commit()
        raise StorageRetentionError("storage_size_mismatch", lease.last_error)
    lease.actual_size_bytes = actual_size
    lease.uploaded_at = _now()
    lease.expires_at = lease.uploaded_at + timedelta(days=int(lease.retention_days))
    lease.status = "uploaded"
    lease.last_error = None
    lease.updated_at = _now()
    db.add(lease)
    db.commit()
    db.refresh(lease)
    return storage_lease_out(lease)


def storage_lease_download_url(
    db: Session,
    *,
    lease: PipelineCreditStorageLease,
    actor_user_id: int,
) -> dict[str, Any]:
    if int(lease.owner_user_id) != int(actor_user_id):
        raise StorageRetentionError("storage_lease_forbidden", "Only the storage purchaser can access this stored object")
    expires_at = _aware(lease.expires_at)
    if lease.status != "uploaded" or expires_at is None or expires_at <= _now():
        raise StorageRetentionError("storage_lease_expired", "This stored object is no longer available")
    try:
        url = create_presigned_download(build_storage_reference(lease.object_key))
    except StorageServiceError as exc:
        raise StorageRetentionError("storage_unavailable", str(exc)) from exc
    return {
        "lease_id": int(lease.id),
        "download_url": url,
        "expires_at": lease.expires_at.isoformat(),
        "boundary": "This read URL is temporary and is refused after the storage lease expires.",
    }


def expire_storage_leases(db: Session, *, limit: int = 100) -> dict[str, int]:
    now = _now()
    candidates = (
        db.query(PipelineCreditStorageLease)
        .filter(PipelineCreditStorageLease.status.in_(["upload_authorized", "uploaded", "deletion_pending"]))
        .order_by(PipelineCreditStorageLease.id.asc())
        .all()
    )
    rows = []
    bounded_limit = max(1, min(int(limit), 500))
    for lease in candidates:
        upload_due = (
            lease.status == "upload_authorized"
            and _aware(lease.upload_expires_at) is not None
            and _aware(lease.upload_expires_at) <= now
        )
        retention_due = (
            lease.status in {"uploaded", "deletion_pending"}
            and _aware(lease.expires_at) is not None
            and _aware(lease.expires_at) <= now
        )
        if upload_due or retention_due:
            rows.append(lease)
            if len(rows) >= bounded_limit:
                break
    deleted = 0
    pending = 0
    for lease in rows:
        try:
            delete_r2_object(object_key=lease.object_key)
        except StorageServiceError as exc:
            lease.status = "deletion_pending"
            lease.last_error = str(exc)
            lease.updated_at = now
            pending += 1
            continue
        lease.status = "upload_expired" if lease.uploaded_at is None else "expired"
        lease.last_error = None
        lease.updated_at = now
        deleted += 1
    if rows:
        db.commit()
    return {"scanned": len(rows), "deleted": deleted, "deletion_pending": pending}
