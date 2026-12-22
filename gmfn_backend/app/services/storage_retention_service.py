from __future__ import annotations

import hashlib
import json
import re
import tempfile
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_UP
from pathlib import Path
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.db.pipeline_credit_models import (
    PipelineCreditServiceSpendOrder,
    PipelineCreditServiceVersion,
    PipelineCreditStorageLease,
)
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
)
from app.services.marketplace_media_quality_service import inspect_video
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
VAULT_PREVIEW_SERVICE_CODE = "vault.preview_hosting"
VAULT_PREVIEW_RETENTION_DAYS = (1, 7, 14, 30, 365)
VAULT_PREVIEW_MAX_DURATION_SECONDS = 180.0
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


def _storage_rate_for_day(
    terms: dict[str, Any],
    *,
    day: date,
    default_rate: Decimal,
) -> Decimal:
    raw_schedule = terms.get("storage_rate_schedule")
    if raw_schedule is None:
        return default_rate
    if not isinstance(raw_schedule, list):
        raise StorageRetentionError(
            "storage_pricing_not_configured",
            "storage_rate_schedule must be a list",
        )
    selected_rate = default_rate
    selected_date: Optional[date] = None
    for entry in raw_schedule:
        if not isinstance(entry, dict):
            raise StorageRetentionError(
                "storage_pricing_not_configured",
                "storage_rate_schedule entries must be objects",
            )
        try:
            effective_date = date.fromisoformat(str(entry.get("effective_date") or ""))
        except ValueError as exc:
            raise StorageRetentionError(
                "storage_pricing_not_configured",
                "storage_rate_schedule effective_date must be YYYY-MM-DD",
            ) from exc
        rate = _positive_decimal(
            entry.get("storage_rate_per_gib_day"),
            field="storage_rate_schedule.storage_rate_per_gib_day",
            allow_zero=True,
        )
        if effective_date <= day and (selected_date is None or effective_date >= selected_date):
            selected_date = effective_date
            selected_rate = rate
    return selected_rate


def _scheduled_storage_cost(
    *,
    terms: dict[str, Any],
    size_bytes: int,
    retention_days: int,
    default_rate: Decimal,
) -> tuple[Decimal, Decimal]:
    start_date = _now().date()
    daily_size = Decimal(size_bytes) / Decimal(1024**3)
    total = Decimal("0")
    for offset in range(retention_days):
        rate = _storage_rate_for_day(
            terms,
            day=start_date + timedelta(days=offset),
            default_rate=default_rate,
        )
        total += daily_size * rate
    average_rate = total / Decimal(retention_days)
    return total, average_rate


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


def validate_vault_preview_context(context: dict[str, Any]) -> dict[str, Any]:
    safe_context = validate_storage_context({**context, "media_type": "video"})
    if not safe_context["content_type"].startswith("video/"):
        raise StorageRetentionError(
            "invalid_preview_content_type",
            "Vault previews must use a supported video content type",
        )
    if safe_context["retention_days"] not in VAULT_PREVIEW_RETENTION_DAYS:
        raise StorageRetentionError(
            "invalid_preview_retention",
            "Vault preview retention must be 1, 7, 14, 30, or 365 days",
        )
    try:
        product_id = int(context.get("product_id") or 0)
        duration_seconds = float(context.get("duration_seconds"))
    except (TypeError, ValueError) as exc:
        raise StorageRetentionError(
            "invalid_preview_metadata",
            "Vault preview product and duration are required",
        ) from exc
    content_sha256 = _clean(context.get("content_sha256")).lower()
    if product_id < 1 or not re.fullmatch(r"[0-9a-f]{64}", content_sha256):
        raise StorageRetentionError(
            "invalid_preview_metadata",
            "Vault preview product and content fingerprint are required",
        )
    if duration_seconds <= 0 or duration_seconds > VAULT_PREVIEW_MAX_DURATION_SECONDS + 0.05:
        raise StorageRetentionError(
            "preview_duration_exceeded",
            "Vault previews must be no longer than 180 seconds",
        )
    block_id = int(context.get("block_id") or 0) or None
    safe_result = {
        **safe_context,
        "product_id": product_id,
        "block_id": block_id,
        "duration_seconds": round(duration_seconds, 3),
        "content_sha256": content_sha256,
        "auto_renew_enabled": bool(context.get("auto_renew_enabled") is True),
    }
    if context.get("_renewal_lease_id") is not None:
        safe_result["_renewal_lease_id"] = int(context["_renewal_lease_id"])
    return safe_result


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


def preview_pricing_for_service(
    service: PipelineCreditServiceVersion,
    context: dict[str, Any],
) -> dict[str, str]:
    if str(service.pricing_mode or "").strip().lower() != "storage_byte_retention":
        raise StorageRetentionError(
            "preview_pricing_not_configured",
            "Vault preview hosting requires an operator-approved cost-only tariff",
        )
    safe_context = validate_vault_preview_context(context)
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
    hosting_cost = _positive_decimal(
        terms.get("gsn_hosting_cost"),
        field="gsn_hosting_cost",
        allow_zero=True,
    )
    if storage_rate == 0 and operation_cost == 0 and hosting_cost == 0:
        raise StorageRetentionError(
            "preview_pricing_not_configured",
            "Vault preview pricing needs attributable storage, operation, or hosting cost",
        )
    storage_cost, effective_storage_rate = _scheduled_storage_cost(
        terms=terms,
        size_bytes=int(safe_context["size_bytes"]),
        retention_days=int(safe_context["retention_days"]),
        default_rate=storage_rate,
    )
    total = (storage_cost + operation_cost + hosting_cost).quantize(
        STORAGE_CREDIT_QUANT,
        rounding=ROUND_UP,
    )
    return {
        "pricing_model": "cost_only",
        "storage_rate_per_gib_day": f"{effective_storage_rate.quantize(STORAGE_RATE_QUANT):f}",
        "provider_operation_cost": f"{operation_cost.quantize(STORAGE_CREDIT_QUANT):.2f}",
        "gsn_hosting_cost": f"{hosting_cost.quantize(STORAGE_CREDIT_QUANT):.2f}",
        "storage_cost": f"{storage_cost.quantize(STORAGE_CREDIT_QUANT, rounding=ROUND_UP):.2f}",
        "subtotal": f"{total:.2f}",
        "margin_percent": "0.00",
        "minimum_credit_cost": "0.00",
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

    service_code = _clean(context.get("_storage_service_code"), STORAGE_SERVICE_CODE)
    safe_context = (
        validate_vault_preview_context(context)
        if service_code == VAULT_PREVIEW_SERVICE_CODE
        else validate_storage_context(context)
    )
    renewal_lease_id = int(context.get("_renewal_lease_id") or 0) if service_code == VAULT_PREVIEW_SERVICE_CODE else 0
    if renewal_lease_id:
        existing = db.get(PipelineCreditStorageLease, renewal_lease_id)
        if existing is None or int(existing.owner_user_id) != int(actor_user_id):
            raise StorageRetentionError("preview_renewal_forbidden", "This preview renewal is not owned by the creator")
        if existing.status != "uploaded":
            raise StorageRetentionError("preview_renewal_unavailable", "Only an active uploaded preview can be renewed")
        existing_expiry = _aware(existing.expires_at) or _now()
        existing.expires_at = max(existing_expiry, _now()) + timedelta(days=int(safe_context["retention_days"]))
        existing.auto_renew_enabled = bool(safe_context.get("auto_renew_enabled") is True)
        existing.updated_at = _now()
        db.add(existing)
        db.flush()
        return storage_lease_out(existing)
    object_prefix = (
        f"vault/public-previews/product-{int(safe_context['product_id'])}"
        if service_code == VAULT_PREVIEW_SERVICE_CODE
        else f"marketplace/retained/{int(actor_user_id)}"
    )
    object_key = generate_object_key(
        object_prefix,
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
        service_code=service_code,
        object_key=object_key,
        requested_size_bytes=int(safe_context["size_bytes"]),
        actual_size_bytes=None,
        expected_duration_seconds=safe_context.get("duration_seconds"),
        actual_duration_seconds=None,
        content_sha256=safe_context.get("content_sha256"),
        retention_days=int(safe_context["retention_days"]),
        quoted_credit_cost=Decimal(str(charged_credit_cost)).quantize(STORAGE_CREDIT_QUANT),
        preview_product_id=safe_context.get("product_id"),
        preview_block_id=safe_context.get("block_id"),
        auto_renew_enabled=bool(safe_context.get("auto_renew_enabled") is True),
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
        "service_code": lease.service_code,
        "object_key": lease.object_key,
        "requested_size_bytes": int(lease.requested_size_bytes),
        "actual_size_bytes": int(lease.actual_size_bytes) if lease.actual_size_bytes is not None else None,
        "actual_duration_seconds": (
            float(lease.actual_duration_seconds)
            if lease.actual_duration_seconds is not None
            else None
        ),
        "expected_duration_seconds": (
            float(lease.expected_duration_seconds)
            if lease.expected_duration_seconds is not None
            else None
        ),
        "preview_product_id": int(lease.preview_product_id) if lease.preview_product_id is not None else None,
        "preview_block_id": int(lease.preview_block_id) if lease.preview_block_id is not None else None,
        "auto_renew_enabled": bool(lease.auto_renew_enabled),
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


def _refund_vault_preview_commitment(
    db: Session,
    *,
    lease: PipelineCreditStorageLease,
    reason: str,
    commit: bool,
) -> None:
    amount = Decimal(str(lease.quoted_credit_cost or 0)).quantize(STORAGE_CREDIT_QUANT)
    if amount > Decimal("0.00"):
        allocate_pipeline_credits(
            db,
            amount=amount,
            idempotency_key=f"vault-preview-refund:{int(lease.id)}",
            owner_type="user",
            owner_user_id=int(lease.owner_user_id),
            currency="PC",
            workflow_key="marketplace.vault_preview.refund",
            reference_type="vault_preview_hosting_lease",
            reference_id=str(int(lease.id)),
            note=f"Pipeline Credit restoration for failed Vault preview hosting: {reason}",
            created_by_user_id=int(lease.owner_user_id),
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            meta={"lease_id": int(lease.id), "reason": reason},
            commit=False,
        )
    if commit:
        db.commit()


def complete_vault_preview_lease(
    db: Session,
    *,
    lease: PipelineCreditStorageLease,
    actor_user_id: int,
) -> dict[str, Any]:
    if lease.service_code != VAULT_PREVIEW_SERVICE_CODE:
        raise StorageRetentionError("preview_lease_invalid", "This is not a Vault preview hosting lease")
    if int(lease.owner_user_id) != int(actor_user_id):
        raise StorageRetentionError("storage_lease_forbidden", "Only the preview creator can complete this upload")
    if lease.status == "uploaded":
        return storage_lease_out(lease)
    if lease.status != "upload_authorized":
        raise StorageRetentionError("storage_lease_unavailable", "This preview upload permit is no longer active")
    upload_expires_at = _aware(lease.upload_expires_at)
    if upload_expires_at is None or upload_expires_at <= _now():
        lease.status = "upload_expired"
        lease.last_error = "The temporary preview upload permit expired before completion."
        lease.updated_at = _now()
        _refund_vault_preview_commitment(db, lease=lease, reason="upload permit expired", commit=False)
        db.add(lease)
        db.commit()
        raise StorageRetentionError("storage_upload_expired", lease.last_error)

    temporary_path: Path | None = None
    try:
        metadata = head_r2_object(object_key=lease.object_key)
        actual_size = int(metadata.get("content_length") or 0)
        if actual_size != int(lease.requested_size_bytes):
            raise StorageRetentionError(
                "preview_size_mismatch",
                "The uploaded preview changed after the quote was issued; no preview was published.",
            )
        if not _clean(metadata.get("content_type")).startswith("video/"):
            raise StorageRetentionError(
                "preview_content_type_mismatch",
                "The uploaded preview is not a video; no preview was published.",
            )
        from app.services.storage_service import download_r2_object

        with tempfile.NamedTemporaryFile(prefix="gsn-vault-preview-", suffix=".video", delete=False) as handle:
            temporary_path = Path(handle.name)
        download_r2_object(object_key=lease.object_key, destination=temporary_path)
        digest = hashlib.sha256(temporary_path.read_bytes()).hexdigest()
        if digest != _clean(lease.content_sha256).lower():
            raise StorageRetentionError(
                "preview_content_mismatch",
                "The uploaded preview does not match the video that was quoted; no preview was published.",
            )
        inspection = inspect_video(temporary_path)
        duration_seconds = float(inspection.duration_seconds or 0)
        if duration_seconds <= 0 or duration_seconds > VAULT_PREVIEW_MAX_DURATION_SECONDS + 0.05:
            raise StorageRetentionError(
                "preview_duration_exceeded",
                "Vault previews must be no longer than 180 seconds; no preview was published.",
            )
        expected_duration = float(lease.expected_duration_seconds or 0)
        if expected_duration and abs(duration_seconds - expected_duration) > 0.2:
            raise StorageRetentionError(
                "preview_duration_mismatch",
                "The uploaded preview duration does not match the quoted video.",
            )
        lease.actual_size_bytes = actual_size
        lease.actual_duration_seconds = round(duration_seconds, 3)
        lease.uploaded_at = _now()
        lease.expires_at = lease.uploaded_at + timedelta(days=int(lease.retention_days))
        lease.status = "uploaded"
        lease.last_error = None
        lease.updated_at = _now()
        db.add(lease)
        db.commit()
        db.refresh(lease)
        return storage_lease_out(lease)
    except StorageRetentionError as exc:
        try:
            delete_r2_object(object_key=lease.object_key)
        except StorageServiceError:
            lease.status = "deletion_pending"
        else:
            lease.status = "rejected"
        lease.last_error = str(exc)
        lease.updated_at = _now()
        _refund_vault_preview_commitment(db, lease=lease, reason=exc.code, commit=False)
        db.add(lease)
        db.commit()
        raise
    except (StorageServiceError, OSError, ValueError) as exc:
        try:
            delete_r2_object(object_key=lease.object_key)
        except StorageServiceError:
            lease.status = "deletion_pending"
        else:
            lease.status = "rejected"
        lease.last_error = str(exc)[:500]
        lease.updated_at = _now()
        _refund_vault_preview_commitment(db, lease=lease, reason="verification failure", commit=False)
        db.add(lease)
        db.commit()
        raise StorageRetentionError("preview_verification_failed", "The uploaded preview could not be verified") from exc
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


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
        if (
            retention_due_for_lease(lease, now=now)
            and lease.service_code == VAULT_PREVIEW_SERVICE_CODE
            and bool(lease.auto_renew_enabled)
        ):
            if _attempt_vault_preview_auto_renew(db, lease=lease):
                continue
        try:
            delete_r2_object(object_key=lease.object_key)
        except StorageServiceError as exc:
            lease.status = "deletion_pending"
            lease.last_error = str(exc)
            lease.updated_at = now
            if lease.service_code == VAULT_PREVIEW_SERVICE_CODE and lease.uploaded_at is None:
                _refund_vault_preview_commitment(db, lease=lease, reason="upload permit expired", commit=False)
            pending += 1
            continue
        if lease.service_code == VAULT_PREVIEW_SERVICE_CODE and lease.uploaded_at is None:
            _refund_vault_preview_commitment(db, lease=lease, reason="upload permit expired", commit=False)
        lease.status = "upload_expired" if lease.uploaded_at is None else "expired"
        lease.last_error = None
        lease.updated_at = now
        deleted += 1
    if rows:
        db.commit()
    return {"scanned": len(rows), "deleted": deleted, "deletion_pending": pending}


def retention_due_for_lease(lease: PipelineCreditStorageLease, *, now: datetime) -> bool:
    return (
        lease.status in {"uploaded", "deletion_pending"}
        and _aware(lease.expires_at) is not None
        and _aware(lease.expires_at) <= now
    )


def _attempt_vault_preview_auto_renew(
    db: Session,
    *,
    lease: PipelineCreditStorageLease,
) -> bool:
    """Debit and extend an opted-in Vault preview only when its lease is due."""
    try:
        from app.services.pipeline_credit_commerce_service import (
            issue_service_quote,
            spend_service_quote,
        )

        expiry_key = int((_aware(lease.expires_at) or _now()).timestamp())
        context = {
            "filename": lease.filename,
            "content_type": lease.content_type,
            "media_type": "video",
            "size_bytes": int(lease.actual_size_bytes or lease.requested_size_bytes),
            "duration_seconds": float(lease.actual_duration_seconds or lease.expected_duration_seconds or 0),
            "content_sha256": _clean(lease.content_sha256),
            "retention_days": int(lease.retention_days),
            "product_id": int(lease.preview_product_id or 0),
            "block_id": int(lease.preview_block_id or 0) or None,
            "clan_id": int(lease.clan_id or 0) or None,
            "auto_renew_enabled": True,
            "_renewal_lease_id": int(lease.id),
            "_storage_service_code": VAULT_PREVIEW_SERVICE_CODE,
        }
        quote = issue_service_quote(
            db,
            actor_user_id=int(lease.owner_user_id),
            service_code=VAULT_PREVIEW_SERVICE_CODE,
            quantity=1,
            region_code="global",
            context=context,
            idempotency_key=f"vault-preview-auto-renew:{int(lease.id)}:{expiry_key}",
        )
        spend_service_quote(
            db,
            actor_user_id=int(lease.owner_user_id),
            quote_key=str(quote.quote_key),
            idempotency_key=f"vault-preview-auto-renew-spend:{int(lease.id)}:{expiry_key}",
        )
        return True
    except Exception as exc:
        db.rollback()
        lease.last_error = f"Automatic renewal was not completed: {str(exc)[:500]}"
        lease.updated_at = _now()
        db.add(lease)
        return False
