from __future__ import annotations

import hashlib
import tempfile
from uuid import uuid4
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplaceProduct, User, VaultBlock
from app.db.pipeline_credit_models import PipelineCreditStorageLease
from app.services.marketplace_media_quality_service import (
    MediaQualityError,
    VAULT_MAX_SOURCE_VIDEO_BYTES,
    inspect_video,
    normalize_marketplace_video,
)
from app.services.pipeline_credit_commerce_service import (
    PipelineCreditCommerceError,
    issue_service_quote,
    quote_out,
    spend_out,
    spend_service_quote,
)
from app.services.payment_operations_policy import PaymentOperationsSuspended
from app.services.storage_retention_service import (
    StorageRetentionError,
    VAULT_PREVIEW_MAX_DURATION_SECONDS,
    VAULT_PREVIEW_RETENTION_DAYS,
    VAULT_PREVIEW_SERVICE_CODE,
    complete_vault_preview_lease,
    storage_lease_out,
)
from app.services.storage_service import StorageServiceError, build_storage_reference, create_presigned_download


router = APIRouter(prefix="/marketplace/vault-preview", tags=["marketplace-vault-preview"])

VAULT_PREVIEW_SOURCE_MAX_SECONDS = 10 * 60
VAULT_PREVIEW_OUTPUT_SECONDS = 3 * 60

ALLOWED_PREVIEW_EXTENSIONS = {".mp4", ".webm", ".mov"}
ALLOWED_PREVIEW_CONTENT_TYPES = {"video/mp4", "video/webm", "video/quicktime"}


class VaultPreviewSpendIn(BaseModel):
    idempotency_key: str = Field(min_length=8, max_length=160)
    confirmed: bool = False


class VaultPreviewRenewalQuoteIn(BaseModel):
    idempotency_key: str = Field(min_length=8, max_length=160)


class VaultPreviewRenewalSpendIn(BaseModel):
    quote_key: str = Field(min_length=8, max_length=96)
    idempotency_key: str = Field(min_length=8, max_length=160)
    confirmed: bool = False


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean(value: Any) -> str:
    return str(value or "").strip()


def _product_for_owner(db: Session, *, product_id: int, current_user: User) -> MarketplaceProduct:
    product = db.get(MarketplaceProduct, int(product_id))
    if product is None:
        raise HTTPException(status_code=404, detail="Vault lesson not found")
    if int(product.seller_user_id) != int(current_user.id) and str(getattr(current_user, "role", "")).lower() != "admin":
        raise HTTPException(status_code=403, detail="Only the lesson creator can fund its public preview")
    if str(getattr(product, "visibility_mode", "") or "").lower() != "vault_private":
        raise HTTPException(status_code=409, detail="Preview hosting is only available for Vault lessons")
    return product


async def _validate_local_preview(file: UploadFile) -> dict[str, Any]:
    filename = Path(_clean(file.filename) or "preview.mp4").name
    extension = Path(filename).suffix.lower()
    content_type = _clean(file.content_type).split(";", 1)[0].lower()
    if extension not in ALLOWED_PREVIEW_EXTENSIONS or content_type not in ALLOWED_PREVIEW_CONTENT_TYPES:
        raise HTTPException(status_code=422, detail="Choose an MP4, WebM, or MOV video for the preview")

    temporary_path: Optional[Path] = None
    digest = hashlib.sha256()
    size_bytes = 0
    try:
        temporary_path = Path(tempfile.gettempdir()) / f"gsn-vault-preview-validation-{uuid4().hex}.video"
        with temporary_path.open("wb") as stream:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size_bytes += len(chunk)
                if size_bytes > VAULT_MAX_SOURCE_VIDEO_BYTES:
                    raise HTTPException(
                        status_code=422,
                        detail=f"The preview is too large. Maximum is {VAULT_MAX_SOURCE_VIDEO_BYTES // (1024 * 1024)}MB.",
                    )
                digest.update(chunk)
                stream.write(chunk)
        if size_bytes <= 0:
            raise HTTPException(status_code=422, detail="The preview video is empty")
        try:
            inspection = inspect_video(temporary_path)
        except MediaQualityError as exc:
            raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc
        duration_seconds = float(inspection.duration_seconds or 0)
        if duration_seconds <= 0 or duration_seconds > VAULT_PREVIEW_MAX_DURATION_SECONDS + 0.05:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "preview_duration_exceeded",
                    "message": "Vault previews must be no longer than 180 seconds. The file was rejected before payment.",
                },
            )
        return {
            "filename": filename,
            "content_type": content_type,
            "size_bytes": size_bytes,
            "duration_seconds": round(duration_seconds, 3),
            "content_sha256": digest.hexdigest(),
            "quality": inspection.as_dict(),
        }
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def _remove_prepared_preview(*paths: Path) -> None:
    for path in paths:
        path.unlink(missing_ok=True)


@router.post("/prepare")
async def prepare_vault_preview(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    del current_user
    filename = Path(_clean(file.filename) or "preview.mp4").name
    extension = Path(filename).suffix.lower()
    content_type = _clean(file.content_type).split(";", 1)[0].lower()
    if extension not in ALLOWED_PREVIEW_EXTENSIONS or content_type not in ALLOWED_PREVIEW_CONTENT_TYPES:
        raise HTTPException(status_code=422, detail="Choose an MP4, WebM, or MOV video for the preview")

    token = uuid4().hex
    source_path = Path(tempfile.gettempdir()) / f"gsn-vault-preview-source-{token}{extension}"
    output_path = Path(tempfile.gettempdir()) / f"gsn-vault-preview-prepared-{token}.mp4"
    try:
        size_bytes = 0
        with source_path.open("wb") as stream:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size_bytes += len(chunk)
                if size_bytes > VAULT_MAX_SOURCE_VIDEO_BYTES:
                    raise HTTPException(
                        status_code=422,
                        detail=f"The preview is too large. Maximum is {VAULT_MAX_SOURCE_VIDEO_BYTES // (1024 * 1024)}MB.",
                    )
                stream.write(chunk)
        if size_bytes <= 0:
            raise HTTPException(status_code=422, detail="The preview video is empty")
        try:
            inspection = inspect_video(
                source_path,
                defer_min_duration_check=True,
                defer_unknown_fps_check=True,
            )
        except MediaQualityError as exc:
            raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc
        if inspection.duration_seconds > VAULT_PREVIEW_SOURCE_MAX_SECONDS + 0.05:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "preview_source_duration_exceeded",
                    "message": "Preview uploads must be no longer than 10 minutes.",
                },
            )
        try:
            normalized = normalize_marketplace_video(
                source_path,
                output_path,
                delivery_profile="vault",
                max_duration_seconds=VAULT_PREVIEW_OUTPUT_SECONDS,
            )
        except MediaQualityError as exc:
            raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc
        if normalized.output.duration_seconds > VAULT_PREVIEW_OUTPUT_SECONDS + 0.05:
            raise HTTPException(status_code=422, detail={"code": "preview_trim_failed", "message": "GSN could not prepare the preview to 3 minutes."})
        return FileResponse(
            output_path,
            media_type="video/mp4",
            filename="gsn-vault-preview.mp4",
            background=BackgroundTask(_remove_prepared_preview, source_path, output_path),
        )
    except Exception:
        _remove_prepared_preview(source_path, output_path)
        raise


def _raise_commerce_error(exc: PipelineCreditCommerceError) -> None:
    status_code = 409 if exc.code in {
        "commercial_quotes_disabled",
        "commercial_enforcement_disabled",
        "insufficient_credits",
        "payment_operations_suspended",
        "quote_expired",
        "quote_not_available",
        "quote_not_found",
        "service_price_not_configured",
        "preview_pricing_not_configured",
        "storage_pricing_not_configured",
        "shadow_quote_not_spendable",
    } else 422
    raise HTTPException(status_code=status_code, detail={"code": exc.code, "message": str(exc)}) from exc


@router.post("/quotes", status_code=201)
async def create_vault_preview_quote(
    product_id: int = Form(..., ge=1),
    retention_days: int = Form(...),
    auto_renew_enabled: bool = Form(default=False),
    idempotency_key: str = Form(..., min_length=8, max_length=160),
    block_id: Optional[int] = Form(default=None, ge=1),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _product_for_owner(db, product_id=product_id, current_user=current_user)
    if block_id:
        block = db.get(VaultBlock, int(block_id))
        if block is None or int(block.product_id or 0) != int(product.id):
            raise HTTPException(status_code=422, detail="The selected Vault position does not belong to this lesson")
    if retention_days not in VAULT_PREVIEW_RETENTION_DAYS:
        raise HTTPException(status_code=422, detail="Choose one of 1, 7, 14, 30, or 365 days for preview hosting")
    metadata = await _validate_local_preview(file)
    context = {
        **metadata,
        "media_type": "video",
        "retention_days": int(retention_days),
        "product_id": int(product.id),
        "block_id": int(block_id) if block_id else None,
        "auto_renew_enabled": bool(auto_renew_enabled),
    }
    try:
        quote = issue_service_quote(
            db,
            actor_user_id=int(current_user.id),
            service_code=VAULT_PREVIEW_SERVICE_CODE,
            quantity=1,
            region_code="global",
            context=context,
            idempotency_key=idempotency_key,
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return {
        "ok": True,
        "quote": quote_out(db, quote),
        "validation": {
            "filename": metadata["filename"],
            "content_type": metadata["content_type"],
            "size_bytes": metadata["size_bytes"],
            "duration_seconds": metadata["duration_seconds"],
            "quality_verified_before_payment": True,
            "payment_boundary": "No Pipeline Credits were taken and no R2 object was created during validation.",
        },
    }


@router.post("/quotes/{quote_key}/spend", status_code=201)
def spend_vault_preview_quote(
    quote_key: str,
    payload: VaultPreviewSpendIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    if not payload.confirmed:
        raise HTTPException(status_code=400, detail="Explicit confirmation is required before Pipeline Credits are debited")
    try:
        order = spend_service_quote(
            db,
            actor_user_id=int(current_user.id),
            quote_key=quote_key,
            idempotency_key=payload.idempotency_key,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=409, detail={"code": "payment_operations_suspended", "message": str(exc)}) from exc
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return {"ok": True, "spend": spend_out(db, order)}


@router.post("/leases/{lease_id}/complete")
def complete_vault_preview_upload(
    lease_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    lease = db.get(PipelineCreditStorageLease, int(lease_id))
    if lease is None:
        raise HTTPException(status_code=404, detail="Vault preview upload permit not found")
    try:
        completed = complete_vault_preview_lease(
            db,
            lease=lease,
            actor_user_id=int(current_user.id),
        )
    except StorageRetentionError as exc:
        status_code = 403 if exc.code == "storage_lease_forbidden" else 409
        raise HTTPException(status_code=status_code, detail={"code": exc.code, "message": str(exc)}) from exc
    return {"ok": True, "lease": completed, "published": True}


@router.get("/leases/{lease_id}")
def get_vault_preview_lease(
    lease_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    lease = db.get(PipelineCreditStorageLease, int(lease_id))
    if lease is None or lease.service_code != VAULT_PREVIEW_SERVICE_CODE:
        raise HTTPException(status_code=404, detail="Vault preview lease not found")
    if int(lease.owner_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Vault preview lease access denied")
    return {"ok": True, "lease": storage_lease_out(lease)}


@router.post("/leases/{lease_id}/renewal-quote", status_code=201)
def create_vault_preview_renewal_quote(
    lease_id: int,
    payload: VaultPreviewRenewalQuoteIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    lease = db.get(PipelineCreditStorageLease, int(lease_id))
    if lease is None or lease.service_code != VAULT_PREVIEW_SERVICE_CODE:
        raise HTTPException(status_code=404, detail="Vault preview lease not found")
    if int(lease.owner_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Vault preview lease access denied")
    if lease.status != "uploaded":
        raise HTTPException(status_code=409, detail="Only an uploaded preview can be renewed")
    context = {
        "filename": lease.filename,
        "content_type": lease.content_type,
        "media_type": "video",
        "size_bytes": int(lease.actual_size_bytes or lease.requested_size_bytes),
        "retention_days": int(lease.retention_days),
        "product_id": int(lease.preview_product_id or 0),
        "block_id": int(lease.preview_block_id or 0) or None,
        "duration_seconds": float(lease.actual_duration_seconds or lease.expected_duration_seconds or 0),
        "content_sha256": _clean(lease.content_sha256),
        "auto_renew_enabled": bool(lease.auto_renew_enabled),
        "_renewal_lease_id": int(lease.id),
    }
    try:
        quote = issue_service_quote(
            db,
            actor_user_id=int(current_user.id),
            service_code=VAULT_PREVIEW_SERVICE_CODE,
            quantity=1,
            region_code="global",
            context=context,
            idempotency_key=payload.idempotency_key,
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return {
        "ok": True,
        "quote": quote_out(db, quote),
        "renewal": {
            "lease_id": int(lease.id),
            "duration_days": int(lease.retention_days),
            "auto_renew_enabled": bool(lease.auto_renew_enabled),
            "boundary": "Renewal is never automatic. The creator must review this amount and explicitly confirm it.",
        },
    }


@router.post("/leases/{lease_id}/renew", status_code=201)
def renew_vault_preview_lease(
    lease_id: int,
    payload: VaultPreviewRenewalSpendIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    lease = db.get(PipelineCreditStorageLease, int(lease_id))
    if lease is None or lease.service_code != VAULT_PREVIEW_SERVICE_CODE:
        raise HTTPException(status_code=404, detail="Vault preview lease not found")
    if int(lease.owner_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Vault preview lease access denied")
    if not payload.confirmed:
        raise HTTPException(status_code=400, detail="Explicit confirmation is required before renewal is debited")
    try:
        order = spend_service_quote(
            db,
            actor_user_id=int(current_user.id),
            quote_key=payload.quote_key,
            idempotency_key=payload.idempotency_key,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=409, detail={"code": "payment_operations_suspended", "message": str(exc)}) from exc
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return {"ok": True, "spend": spend_out(db, order), "renewed_lease_id": int(lease.id)}


@router.get("/public/products/{product_id}/playback")
def get_public_vault_preview_playback(
    product_id: int,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    product = db.get(MarketplaceProduct, int(product_id))
    if product is None or not bool(product.is_active) or str(product.visibility_mode or "").lower() != "vault_private":
        raise HTTPException(status_code=404, detail="Preview not found")
    lease = (
        db.query(PipelineCreditStorageLease)
        .filter(PipelineCreditStorageLease.service_code == VAULT_PREVIEW_SERVICE_CODE)
        .filter(PipelineCreditStorageLease.preview_product_id == int(product.id))
        .filter(PipelineCreditStorageLease.status == "uploaded")
        .filter(PipelineCreditStorageLease.expires_at > _now())
        .order_by(PipelineCreditStorageLease.created_at.desc(), PipelineCreditStorageLease.id.desc())
        .first()
    )
    if lease is None:
        raise HTTPException(status_code=404, detail="No active public preview is available")
    try:
        playback_url = create_presigned_download(build_storage_reference(lease.object_key))
    except StorageServiceError as exc:
        raise HTTPException(status_code=503, detail="Preview playback is temporarily unavailable") from exc
    return {
        "ok": True,
        "product_id": int(product.id),
        "playback_url": playback_url,
        "duration_seconds": float(lease.actual_duration_seconds or lease.expected_duration_seconds or 0),
        "expires_at": lease.expires_at.isoformat() if lease.expires_at else None,
        "access_mode": "public_preview_only",
        "full_lesson_access": "Use the existing protected buyer-creator trade and Pipeline Credit lesson purchase flow.",
    }
