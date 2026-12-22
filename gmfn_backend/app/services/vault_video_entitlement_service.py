from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.db.models import (
    MarketplaceProduct,
    ProtectedTradeRecord,
    VaultVideoEntitlement,
)
from app.services.payment_operations_policy import require_payment_operations_enabled
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
    debit_pipeline_credits,
)
from app.services.storage_service import (
    StorageServiceError,
    build_storage_reference,
    create_presigned_download,
    head_r2_object,
    r2_object_key_from_public_url,
)


ENTITLEMENT_AWAITING_MEDIA = "awaiting_media"
ENTITLEMENT_PAID_PENDING_DELIVERY = "paid_pending_delivery"
ENTITLEMENT_ACTIVE = "active"
ENTITLEMENT_REVOKED = "revoked"
ENTITLEMENT_EXPIRED = "expired"
ENTITLEMENT_REFUNDED = "refunded"

ENTITLEMENT_BOUNDARY_NOTE = (
    "This delivery is unlocked by an automatic Pipeline Credit purchase. "
    "The debit is recorded in GSN's existing Pipeline Credit ledger."
)
NEGOTIATED_ENTITLEMENT_BOUNDARY_NOTE = (
    "This delivery follows the optional private creator-customer negotiation lane. "
    "Platform Pipeline Credit purchases use the automatic Vault checkout instead."
)


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _safe_text(value: Any) -> str:
    return str(value or "").strip()


def normalize_full_video_storage_ref(value: Any) -> str:
    raw = _safe_text(value)
    if not raw:
        raise ValueError("A private R2 full-video storage reference is required")
    key = r2_object_key_from_public_url(raw)
    if not key:
        raise ValueError("Full video must use a configured private R2 storage reference")
    reference = build_storage_reference(key)
    if not reference:
        raise ValueError("Cloudflare R2 storage is not configured")
    return reference


def verify_full_video_storage_ref(value: Any) -> dict[str, Any]:
    reference = normalize_full_video_storage_ref(value)
    try:
        metadata = head_r2_object(object_key=r2_object_key_from_public_url(reference) or "")
    except StorageServiceError as exc:
        raise ValueError(str(exc)) from exc
    content_type = _safe_text(metadata.get("content_type")).lower()
    if not content_type.startswith("video/"):
        raise ValueError("The protected full-video object must have a video content type")
    byte_size = int(metadata.get("content_length") or 0)
    if byte_size <= 0:
        raise ValueError("The protected full-video object is empty")
    return {
        "storage_ref": reference,
        "content_type": content_type,
        "byte_size": byte_size,
    }


def get_vault_video_entitlement(
    db: Session,
    *,
    trade_id: int,
) -> Optional[VaultVideoEntitlement]:
    return (
        db.query(VaultVideoEntitlement)
        .filter(VaultVideoEntitlement.protected_trade_id == int(trade_id))
        .first()
    )


def get_direct_vault_video_entitlement(
    db: Session,
    *,
    product_id: int,
    buyer_user_id: int,
) -> Optional[VaultVideoEntitlement]:
    return (
        db.query(VaultVideoEntitlement)
        .filter(VaultVideoEntitlement.product_id == int(product_id))
        .filter(VaultVideoEntitlement.buyer_user_id == int(buyer_user_id))
        .filter(VaultVideoEntitlement.pipeline_credit_ledger_entry_id.isnot(None))
        .order_by(VaultVideoEntitlement.id.desc())
        .first()
    )


def _pipeline_credit_price(value: Any) -> Decimal:
    try:
        amount = Decimal(str(value or "")).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Pipeline Credit price must be a valid decimal amount") from exc
    if amount <= Decimal("0.00"):
        raise ValueError("Pipeline Credit price must be greater than zero")
    return amount


def purchase_vault_video_with_pipeline_credits(
    db: Session,
    *,
    product: MarketplaceProduct,
    buyer_user_id: int,
    idempotency_key: str,
) -> VaultVideoEntitlement:
    buyer_id = int(buyer_user_id)
    if int(getattr(product, "seller_user_id", 0) or 0) == buyer_id:
        raise ValueError("A creator cannot purchase their own Vault video")
    if not bool(getattr(product, "is_active", True)) or _safe_text(
        getattr(product, "visibility_mode", "")
    ).lower() != "vault_private":
        raise ValueError("This Vault video is no longer available")

    existing = get_direct_vault_video_entitlement(
        db,
        product_id=int(product.id),
        buyer_user_id=buyer_id,
    )
    if existing is not None:
        return existing

    purchase_key = _safe_text(idempotency_key)
    if not purchase_key:
        raise ValueError("A purchase idempotency key is required")
    amount = _pipeline_credit_price(getattr(product, "pipeline_credit_price", None))
    storage_ref = _safe_text(getattr(product, "full_video_storage_ref", None))
    if not storage_ref:
        raise ValueError("The creator has not attached the full production video yet")
    storage_metadata = verify_full_video_storage_ref(storage_ref)

    entitlement = VaultVideoEntitlement(
        protected_trade_id=None,
        pipeline_credit_ledger_entry_id=None,
        purchase_idempotency_key=purchase_key,
        purchase_amount=amount,
        purchase_currency="PC",
        product_id=int(product.id),
        shop_id=int(product.shop_id),
        seller_user_id=int(product.seller_user_id),
        buyer_user_id=buyer_id,
        storage_ref=storage_metadata["storage_ref"],
        content_type=storage_metadata.get("content_type"),
        byte_size=int(storage_metadata.get("byte_size") or 0) or None,
        status=ENTITLEMENT_PAID_PENDING_DELIVERY,
        created_at=_now_utc(),
        updated_at=_now_utc(),
    )
    try:
        db.add(entitlement)
        db.flush()
        require_payment_operations_enabled()
        ledger_entry = debit_pipeline_credits(
            db,
            amount=amount,
            idempotency_key=purchase_key,
            workflow_key="marketplace.vault_video.purchase",
            owner_user_id=buyer_id,
            reference_type="vault_video_entitlement",
            reference_id=str(entitlement.id),
            note="Automatic Vault full-video purchase",
            created_by_user_id=buyer_id,
            meta={
                "product_id": int(product.id),
                "shop_id": int(product.shop_id),
                "seller_user_id": int(product.seller_user_id),
                "purchase_currency": "PC",
            },
            commit=False,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            credit_market="global",
        )
        entitlement.pipeline_credit_ledger_entry_id = int(ledger_entry.id)
        entitlement.status = ENTITLEMENT_PAID_PENDING_DELIVERY
        entitlement.granted_at = _now_utc()
        entitlement.updated_at = _now_utc()
        db.add(entitlement)
        db.commit()
        db.refresh(entitlement)
        return entitlement
    except Exception:
        db.rollback()
        raise


def _restore_vault_video_pipeline_credits(
    db: Session,
    *,
    entitlement: VaultVideoEntitlement,
    reason: str = "bought_by_mistake",
    actor_user_id: Optional[int] = None,
    allow_after_delivery: bool = False,
) -> VaultVideoEntitlement:
    locked = (
        db.query(VaultVideoEntitlement)
        .filter(VaultVideoEntitlement.id == int(entitlement.id))
        .with_for_update()
        .one()
    )
    if locked.protected_trade_id is not None:
        raise ValueError("Negotiated-trade entitlements must be handled through support")
    if locked.refund_ledger_entry_id is not None or _safe_text(locked.status).lower() == ENTITLEMENT_REFUNDED:
        return locked
    status = _safe_text(locked.status).lower()
    if status != ENTITLEMENT_PAID_PENDING_DELIVERY and not (
        allow_after_delivery and status == ENTITLEMENT_ACTIVE
    ):
        raise ValueError("This purchase is no longer eligible for this refund")
    if not allow_after_delivery and (
        locked.delivery_started_at is not None or int(locked.download_count or 0) > 0
    ):
        raise ValueError("Automatic refund is unavailable after delivery started")
    amount = locked.purchase_amount
    if amount is None or amount <= Decimal("0.00"):
        raise ValueError("This entitlement has no refundable Pipeline Credit amount")
    require_payment_operations_enabled()
    refund_key = f"vault-video-refund:{int(locked.id)}"
    try:
        refund_entry = allocate_pipeline_credits(
            db,
            amount=amount,
            idempotency_key=refund_key,
            workflow_key="marketplace.vault_video.refund",
            owner_user_id=int(locked.buyer_user_id),
            reference_type="vault_video_entitlement_refund",
            reference_id=str(locked.id),
            note="Pipeline Credit restoration for Vault video refund",
            created_by_user_id=int(actor_user_id or locked.buyer_user_id),
            meta={
                "entitlement_id": int(locked.id),
                "product_id": int(locked.product_id),
                "original_pipeline_credit_ledger_entry_id": int(locked.pipeline_credit_ledger_entry_id),
                "refund_reason": _safe_text(reason) or "bought_by_mistake",
                "refund_currency": "PC",
            },
            commit=False,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            credit_market="global",
        )
        locked.refund_ledger_entry_id = int(refund_entry.id)
        locked.refund_reason = _safe_text(reason)[:64] or "bought_by_mistake"
        locked.refunded_at = _now_utc()
        locked.revoked_at = locked.refunded_at
        locked.status = ENTITLEMENT_REFUNDED
        locked.updated_at = locked.refunded_at
        db.add(locked)
        db.commit()
        db.refresh(locked)
        return locked
    except Exception:
        db.rollback()
        raise


def refund_vault_video_before_delivery(
    db: Session,
    *,
    entitlement: VaultVideoEntitlement,
    reason: str = "bought_by_mistake",
    actor_user_id: Optional[int] = None,
) -> VaultVideoEntitlement:
    """Restore Pipeline Credits only before protected delivery starts."""
    return _restore_vault_video_pipeline_credits(
        db,
        entitlement=entitlement,
        reason=reason,
        actor_user_id=actor_user_id,
        allow_after_delivery=False,
    )


def refund_vault_video_for_fault(
    db: Session,
    *,
    entitlement: VaultVideoEntitlement,
    reason: str,
    actor_user_id: int,
) -> VaultVideoEntitlement:
    """Restore Pipeline Credits after an admin-approved content fault."""
    normalized_reason = _safe_text(reason).lower()
    if normalized_reason not in {"content_fault", "wrong_video", "misdescribed", "unauthorized"}:
        raise ValueError("An approved content-fault reason is required")
    return _restore_vault_video_pipeline_credits(
        db,
        entitlement=entitlement,
        reason=normalized_reason,
        actor_user_id=actor_user_id,
        allow_after_delivery=True,
    )


def sync_vault_video_entitlement(
    db: Session,
    *,
    trade: ProtectedTradeRecord,
    commit: bool = False,
) -> Optional[VaultVideoEntitlement]:
    trade_id = int(getattr(trade, "id", 0) or 0)
    product_id = int(getattr(trade, "product_id", 0) or 0)
    shop_id = int(getattr(trade, "shop_id", 0) or 0)
    seller_user_id = int(getattr(trade, "seller_user_id", 0) or 0)
    buyer_user_id = int(getattr(trade, "buyer_user_id", 0) or 0)
    if not all((trade_id, product_id, shop_id, seller_user_id, buyer_user_id)):
        return None

    product = db.get(MarketplaceProduct, product_id)
    if (
        product is None
        or int(getattr(product, "shop_id", 0) or 0) != shop_id
        or _safe_text(getattr(product, "visibility_mode", "")).lower() != "vault_private"
    ):
        return None

    entitlement = get_vault_video_entitlement(db, trade_id=trade_id)
    payment_received = _safe_text(getattr(trade, "payment_status", "")).lower() == "seller_confirmed_received"
    revoked_trade = _safe_text(getattr(trade, "status", "")).lower() == "cancelled"
    storage_ref = _safe_text(getattr(product, "full_video_storage_ref", None)) or None

    if entitlement is None:
        if not payment_received and not revoked_trade:
            return None
        entitlement = VaultVideoEntitlement(
            protected_trade_id=trade_id,
            product_id=product_id,
            shop_id=shop_id,
            seller_user_id=seller_user_id,
            buyer_user_id=buyer_user_id,
            storage_ref=storage_ref,
            status=ENTITLEMENT_REVOKED if revoked_trade else (
                ENTITLEMENT_ACTIVE if storage_ref else ENTITLEMENT_AWAITING_MEDIA
            ),
            granted_at=_now_utc() if payment_received and storage_ref and not revoked_trade else None,
            revoked_at=_now_utc() if revoked_trade else None,
            created_at=_now_utc(),
            updated_at=_now_utc(),
        )
        db.add(entitlement)
    else:
        if revoked_trade:
            entitlement.status = ENTITLEMENT_REVOKED
            entitlement.revoked_at = entitlement.revoked_at or _now_utc()
        elif payment_received and storage_ref:
            if entitlement.storage_ref != storage_ref:
                entitlement.storage_ref = storage_ref
            if entitlement.status == ENTITLEMENT_AWAITING_MEDIA:
                entitlement.status = ENTITLEMENT_ACTIVE
                entitlement.granted_at = entitlement.granted_at or _now_utc()
        entitlement.updated_at = _now_utc()

    db.flush()
    if commit:
        db.commit()
        db.refresh(entitlement)
    return entitlement


def attach_full_video_to_product(
    db: Session,
    *,
    product: MarketplaceProduct,
    storage_metadata: dict[str, Any],
    filename: Optional[str] = None,
) -> dict[str, Any]:
    storage_ref = _safe_text(storage_metadata.get("storage_ref"))
    if not storage_ref:
        raise ValueError("Verified full-video storage metadata is required")
    product.full_video_storage_ref = storage_ref
    db.add(product)
    entitlements = (
        db.query(VaultVideoEntitlement)
        .filter(
            VaultVideoEntitlement.product_id == int(product.id),
            VaultVideoEntitlement.status == ENTITLEMENT_AWAITING_MEDIA,
        )
        .all()
    )
    now = _now_utc()
    for entitlement in entitlements:
        entitlement.storage_ref = storage_ref
        entitlement.content_type = _safe_text(storage_metadata.get("content_type")) or None
        entitlement.byte_size = int(storage_metadata.get("byte_size") or 0) or None
        entitlement.filename = _safe_text(filename) or entitlement.filename
        entitlement.status = ENTITLEMENT_ACTIVE
        entitlement.granted_at = entitlement.granted_at or now
        entitlement.updated_at = now
        db.add(entitlement)
    db.flush()
    return {
        "product_id": int(product.id),
        "entitlements_activated": len(entitlements),
        "storage_provider": "cloudflare_r2",
    }


def entitlement_out(
    entitlement: Optional[VaultVideoEntitlement],
    *,
    include_delivery: bool = False,
    negotiated: bool = False,
) -> dict[str, Any]:
    if entitlement is None:
        return {
            "status": "not_created",
            "delivery_ready": False,
            "boundary_note": (
                NEGOTIATED_ENTITLEMENT_BOUNDARY_NOTE
                if negotiated
                else ENTITLEMENT_BOUNDARY_NOTE
            ),
        }
    result: dict[str, Any] = {
        "id": int(entitlement.id),
        "protected_trade_id": (
            int(entitlement.protected_trade_id)
            if entitlement.protected_trade_id is not None
            else None
        ),
        "pipeline_credit_ledger_entry_id": (
            int(entitlement.pipeline_credit_ledger_entry_id)
            if entitlement.pipeline_credit_ledger_entry_id is not None
            else None
        ),
        "purchase_amount": (
            str(entitlement.purchase_amount)
            if entitlement.purchase_amount is not None
            else None
        ),
        "purchase_currency": _safe_text(entitlement.purchase_currency) or "PC",
        "product_id": int(entitlement.product_id),
        "status": _safe_text(entitlement.status) or ENTITLEMENT_AWAITING_MEDIA,
        "delivery_ready": _safe_text(entitlement.status).lower() in {
            ENTITLEMENT_ACTIVE,
            ENTITLEMENT_PAID_PENDING_DELIVERY,
        },
        "delivery_started": entitlement.delivery_started_at is not None,
        "delivery_started_at": entitlement.delivery_started_at,
        "refund_ledger_entry_id": (
            int(entitlement.refund_ledger_entry_id)
            if entitlement.refund_ledger_entry_id is not None
            else None
        ),
        "refunded_at": entitlement.refunded_at,
        "refund_reason": entitlement.refund_reason,
        "refund_eligible": (
            _safe_text(entitlement.status).lower() == ENTITLEMENT_PAID_PENDING_DELIVERY
            and entitlement.delivery_started_at is None
        ),
        "filename": entitlement.filename,
        "content_type": entitlement.content_type,
        "byte_size": entitlement.byte_size,
        "granted_at": entitlement.granted_at,
        "expires_at": entitlement.expires_at,
        "download_count": int(entitlement.download_count or 0),
        "last_downloaded_at": entitlement.last_downloaded_at,
        "boundary_note": (
            NEGOTIATED_ENTITLEMENT_BOUNDARY_NOTE
            if entitlement.protected_trade_id is not None
            else ENTITLEMENT_BOUNDARY_NOTE
        ),
    }
    if include_delivery:
        result["delivery_url"] = None
    return result


def create_entitlement_delivery_url(
    db: Session,
    *,
    entitlement: VaultVideoEntitlement,
) -> str:
    locked = (
        db.query(VaultVideoEntitlement)
        .filter(VaultVideoEntitlement.id == int(entitlement.id))
        .with_for_update()
        .one()
    )
    status = _safe_text(locked.status).lower()
    if status not in {ENTITLEMENT_ACTIVE, ENTITLEMENT_PAID_PENDING_DELIVERY}:
        raise ValueError("The full production video is not ready for download")
    if locked.expires_at is not None and locked.expires_at <= _now_utc():
        locked.status = ENTITLEMENT_EXPIRED
        locked.updated_at = _now_utc()
        db.add(locked)
        db.commit()
        raise ValueError("This video entitlement has expired")
    storage_ref = _safe_text(locked.storage_ref)
    if not storage_ref:
        raise ValueError("The seller has not attached the full production video yet")
    try:
        url = create_presigned_download(storage_ref, expires=600)
    except StorageServiceError as exc:
        raise ValueError(str(exc)) from exc
    now = _now_utc()
    if locked.pipeline_credit_ledger_entry_id is not None and locked.delivery_started_at is None:
        locked.delivery_started_at = now
        locked.status = ENTITLEMENT_ACTIVE
    locked.download_count = int(locked.download_count or 0) + 1
    locked.last_downloaded_at = now
    locked.updated_at = now
    db.add(locked)
    db.commit()
    return url
