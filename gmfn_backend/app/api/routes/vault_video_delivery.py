from __future__ import annotations

import hashlib
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplaceProduct, User
from app.services.protected_trade_service import get_trade_for_user
from app.services.payment_operations_policy import PaymentOperationsSuspended
from app.services.pipeline_credit_service import (
    InsufficientPipelineCreditError,
    PipelineCreditError,
)
from app.services.storage_service import (
    StorageServiceError,
    build_storage_reference,
    create_presigned_upload,
    generate_object_key,
)
from app.services.vault_video_entitlement_service import (
    create_entitlement_delivery_url,
    entitlement_out,
    attach_full_video_to_product,
    verify_full_video_storage_ref,
    get_vault_video_entitlement,
    get_direct_vault_video_entitlement,
    purchase_vault_video_with_pipeline_credits,
    refund_vault_video_for_fault,
    refund_vault_video_before_delivery,
)
from app.db.models import VaultVideoEntitlement
from app.services.vault_access_service import resolve_vault_purchase_access


router = APIRouter(prefix="/marketplace/vault-video", tags=["marketplace-vault-video"])


class VaultVideoUploadUrlIn(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_type: str = Field(min_length=1, max_length=120)
    expires: int = Field(default=900, ge=60, le=3600)

    @field_validator("filename", "content_type", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value


class VaultVideoUploadCompleteIn(BaseModel):
    object_key: str = Field(min_length=1, max_length=760)
    filename: Optional[str] = Field(default=None, max_length=255)

    @field_validator("object_key", "filename", mode="before")
    @classmethod
    def _reject_non_text_completion_controls(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value


class VaultVideoPurchaseIn(BaseModel):
    idempotency_key: str = Field(min_length=8, max_length=160)
    vault_purchase_access_token: str = Field(min_length=1, max_length=4096)

    @field_validator("idempotency_key", "vault_purchase_access_token", mode="before")
    @classmethod
    def _reject_non_text_purchase_controls(cls, value: Any, info: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class VaultVideoRefundIn(BaseModel):
    reason: Literal["bought_by_mistake"] = "bought_by_mistake"


class VaultVideoFaultRefundIn(BaseModel):
    reason: Literal["content_fault", "wrong_video", "misdescribed", "unauthorized"]
    support_case_id: Optional[int] = Field(default=None, ge=1)


def _product_or_404(db: Session, product_id: int) -> MarketplaceProduct:
    product = db.get(MarketplaceProduct, int(product_id))
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


def _require_product_owner(product: MarketplaceProduct, current_user: User) -> None:
    if int(getattr(product, "seller_user_id", 0) or 0) != int(getattr(current_user, "id", 0) or 0):
        if str(getattr(current_user, "role", "") or "").lower() != "admin":
            raise HTTPException(status_code=403, detail="Only the product seller can manage the full video")


def _require_platform_admin(current_user: User) -> None:
    if str(getattr(current_user, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Only a GSN admin can approve a post-delivery video refund")


def _resolve_direct_purchase_product(
    db: Session,
    *,
    product_id: int,
    buyer_user_id: int,
    vault_purchase_access_token: str,
) -> MarketplaceProduct:
    product = _product_or_404(db, product_id)
    try:
        return resolve_vault_purchase_access(
            db,
            purchase_access_token=vault_purchase_access_token,
            buyer_user_id=int(buyer_user_id),
            product_id=int(product.id),
            shop_id=int(product.shop_id),
        )
    except ValueError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


def _direct_purchase_idempotency_key(*, buyer_user_id: int, product_id: int, request_key: str) -> str:
    digest = hashlib.sha256(
        f"{int(buyer_user_id)}:{int(product_id)}:{request_key.strip()}".encode("utf-8")
    ).hexdigest()
    return f"vault-video-purchase:{int(buyer_user_id)}:{int(product_id)}:{digest}"


@router.post("/products/{product_id}/upload-url")
def create_vault_video_upload_url(
    product_id: int,
    payload: VaultVideoUploadUrlIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _product_or_404(db, product_id)
    _require_product_owner(product, current_user)
    if str(getattr(product, "visibility_mode", "") or "").lower() != "vault_private":
        raise HTTPException(status_code=409, detail="Full production video delivery is only available for Vault products")
    content_type = payload.content_type.strip().lower()
    if not content_type.startswith("video/"):
        raise HTTPException(status_code=422, detail="The full production asset must be a video")
    object_key = generate_object_key(
        f"marketplace/vault/full/product-{int(product.id)}",
        payload.filename,
    )
    try:
        result = create_presigned_upload(
            db=db,
            object_key=object_key,
            content_type=content_type,
            expires=int(payload.expires),
            reference_type="vault_full_video_upload",
            reference_id=f"product:{int(product.id)}",
            clan_id=int(product.clan_id),
            user_id=int(current_user.id),
            meta={
                "product_id": int(product.id),
                "shop_id": int(product.shop_id),
                "media_type": "video",
            },
        )
    except StorageServiceError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "vault_full_video_upload_unavailable",
                "message": str(exc),
                "boundary": "No full-video upload URL is issued without configured R2 storage and its existing provider-spend gate.",
            },
        ) from exc
    return {
        "ok": True,
        "storage_provider": "cloudflare_r2",
        "object_key": result["object_key"],
        "upload_url": result["upload_url"],
        "expires_in_seconds": int(payload.expires),
        "next_step": "Upload the video to the signed URL, then call the completion route with the same object_key.",
    }


@router.post("/products/{product_id}/complete")
def complete_vault_video_upload(
    product_id: int,
    payload: VaultVideoUploadCompleteIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _product_or_404(db, product_id)
    _require_product_owner(product, current_user)
    if str(getattr(product, "visibility_mode", "") or "").lower() != "vault_private":
        raise HTTPException(status_code=409, detail="Full production video delivery is only available for Vault products")
    expected_prefix = f"marketplace/vault/full/product-{int(product.id)}/"
    object_key = payload.object_key.strip().lstrip("/")
    if not object_key.startswith(expected_prefix):
        raise HTTPException(status_code=400, detail="The uploaded object does not belong to this product")
    try:
        metadata = verify_full_video_storage_ref(build_storage_reference(object_key))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    result = attach_full_video_to_product(
        db,
        product=product,
        storage_metadata=metadata,
        filename=payload.filename,
    )
    db.commit()
    db.refresh(product)
    return {"ok": True, **result}


@router.get("/trades/{trade_id}")
def get_vault_video_entitlement_for_trade(
    trade_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    trade = get_trade_for_user(db, trade_id=int(trade_id), current_user=current_user)
    entitlement = get_vault_video_entitlement(db, trade_id=int(trade.id))
    return entitlement_out(
        entitlement,
        include_delivery=int(getattr(current_user, "id", 0) or 0) == int(getattr(trade, "buyer_user_id", 0) or 0),
        negotiated=True,
    )


@router.get("/trades/{trade_id}/download")
def get_vault_video_download_url(
    trade_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    trade = get_trade_for_user(db, trade_id=int(trade_id), current_user=current_user)
    if int(getattr(current_user, "id", 0) or 0) != int(getattr(trade, "buyer_user_id", 0) or 0):
        raise HTTPException(status_code=403, detail="Only the buyer can download the purchased video")
    entitlement = get_vault_video_entitlement(db, trade_id=int(trade.id))
    if entitlement is None:
        raise HTTPException(status_code=404, detail="The seller has not recorded payment for this video")
    try:
        url = create_entitlement_delivery_url(db, entitlement=entitlement)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        **entitlement_out(entitlement),
        "delivery_url": url,
        "delivery_url_expires_in_seconds": 600,
    }


@router.post("/products/{product_id}/purchase")
def purchase_vault_video(
    product_id: int,
    payload: VaultVideoPurchaseIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _resolve_direct_purchase_product(
        db,
        product_id=product_id,
        buyer_user_id=int(current_user.id),
        vault_purchase_access_token=payload.vault_purchase_access_token,
    )
    purchase_key = _direct_purchase_idempotency_key(
        buyer_user_id=int(current_user.id),
        product_id=int(product.id),
        request_key=payload.idempotency_key,
    )
    try:
        entitlement = purchase_vault_video_with_pipeline_credits(
            db,
            product=product,
            buyer_user_id=int(current_user.id),
            idempotency_key=purchase_key,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except InsufficientPipelineCreditError as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except PipelineCreditError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        **entitlement_out(entitlement),
        "ok": True,
        "purchase_status": (
            "refunded"
            if str(getattr(entitlement, "status", "")).lower() == "refunded"
            else "paid"
        ),
        "charge_mode": "pipeline_credit",
        "delivery_url": None,
        "delivery_started": bool(getattr(entitlement, "delivery_started_at", None)),
        "next_step": "Accept and download the full video when you are ready. Automatic refund remains available until delivery starts.",
    }


@router.get("/products/{product_id}/entitlement")
def get_direct_vault_video_entitlement_status(
    product_id: int,
    vault_purchase_access_token: str = Query(..., min_length=1, max_length=4096),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _resolve_direct_purchase_product(
        db,
        product_id=product_id,
        buyer_user_id=int(current_user.id),
        vault_purchase_access_token=vault_purchase_access_token,
    )
    entitlement = get_direct_vault_video_entitlement(
        db,
        product_id=int(product.id),
        buyer_user_id=int(current_user.id),
    )
    return entitlement_out(entitlement)


@router.get("/products/{product_id}/download")
def get_direct_vault_video_download_url(
    product_id: int,
    vault_purchase_access_token: str = Query(..., min_length=1, max_length=4096),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _resolve_direct_purchase_product(
        db,
        product_id=product_id,
        buyer_user_id=int(current_user.id),
        vault_purchase_access_token=vault_purchase_access_token,
    )
    entitlement = get_direct_vault_video_entitlement(
        db,
        product_id=int(product.id),
        buyer_user_id=int(current_user.id),
    )
    if entitlement is None:
        raise HTTPException(status_code=404, detail="This Vault video has not been purchased with Pipeline Credits")
    try:
        url = create_entitlement_delivery_url(db, entitlement=entitlement)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        **entitlement_out(entitlement),
        "ok": True,
        "purchase_status": "paid",
        "charge_mode": "pipeline_credit",
        "delivery_url": url,
        "delivery_url_expires_in_seconds": 600,
    }


@router.post("/products/{product_id}/refund")
def refund_direct_vault_video_purchase(
    product_id: int,
    payload: VaultVideoRefundIn,
    vault_purchase_access_token: str = Query(..., min_length=1, max_length=4096),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    product = _resolve_direct_purchase_product(
        db,
        product_id=product_id,
        buyer_user_id=int(current_user.id),
        vault_purchase_access_token=vault_purchase_access_token,
    )
    entitlement = get_direct_vault_video_entitlement(
        db,
        product_id=int(product.id),
        buyer_user_id=int(current_user.id),
    )
    if entitlement is None:
        raise HTTPException(status_code=404, detail="This Vault video has not been purchased with Pipeline Credits")
    try:
        refunded = refund_vault_video_before_delivery(
            db,
            entitlement=entitlement,
            reason=payload.reason,
            actor_user_id=int(current_user.id),
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PipelineCreditError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        **entitlement_out(refunded),
        "ok": True,
        "refund_status": "restored_pipeline_credits",
        "refund_amount": str(refunded.purchase_amount),
        "refund_currency": "PC",
        "message": "The Pipeline Credits were restored. Delivery for this entitlement is revoked.",
    }


@router.post("/entitlements/{entitlement_id}/fault-refund")
def admin_refund_vault_video_for_fault(
    entitlement_id: int,
    payload: VaultVideoFaultRefundIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_platform_admin(current_user)
    entitlement = db.get(VaultVideoEntitlement, int(entitlement_id))
    if entitlement is None:
        raise HTTPException(status_code=404, detail="Vault video entitlement not found")
    if entitlement.pipeline_credit_ledger_entry_id is None:
        raise HTTPException(status_code=409, detail="Only direct Pipeline Credit purchases can use this refund path")
    try:
        refunded = refund_vault_video_for_fault(
            db,
            entitlement=entitlement,
            reason=payload.reason,
            actor_user_id=int(current_user.id),
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PipelineCreditError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        **entitlement_out(refunded),
        "ok": True,
        "refund_status": "admin_approved_fault_refund",
        "refund_amount": str(refunded.purchase_amount),
        "refund_currency": "PC",
        "support_case_id": payload.support_case_id,
        "message": "The approved content-fault refund restored Pipeline Credits and revoked delivery.",
    }
