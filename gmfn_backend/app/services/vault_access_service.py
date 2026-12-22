from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from jose import JWTError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, decode_token
from app.db.models import MarketplaceProduct, MarketplaceShop, VaultAccessLink, VaultBlock
from app.services.community_domain_feature_policy import (
    COMMUNITY_DOMAIN_FEATURE_MODE_OFF,
    COMMUNITY_DOMAIN_FEATURE_VAULT,
    community_domain_feature_mode_for_clan,
)
from app.services.feature_entitlements_service import has_active_feature
from app.services.vault_domain_service import (
    find_vault_block_for_product,
    log_vault_access,
)
from app.services.shop_voice_service import SHOP_VOICE_VAULT_WELCOME, shop_voice_payload
from app.services.storage_service import (
    StorageServiceError,
    create_presigned_download,
    is_vault_private_media_reference,
    is_vault_private_video_reference,
)

FEATURE_VAULT_SLOT = "vault_slot"
VISIBILITY_VAULT = "vault_private"
DEFAULT_LINK_EXPIRY_HOURS = 72
VAULT_TRANSACTION_TOKEN_MINUTES = 60
VAULT_OPEN_CONTINUATION_TOKEN_TYPE = "vault_open_continuation"
VAULT_PURCHASE_ACCESS_TOKEN_TYPE = "vault_purchase_access"


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _safe_str(value: Any, default: str = "") -> str:
    if value is None:
        return default
    text = str(value).strip()
    return text if text else default


def _to_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _generate_token() -> str:
    return secrets.token_urlsafe(24)


def _shop_payload(shop: MarketplaceShop) -> Dict[str, Any]:
    return {
        "id": int(shop.id),
        "clan_id": int(shop.clan_id) if shop.clan_id is not None else None,
        "owner_user_id": int(shop.owner_user_id),
        "name": _safe_str(getattr(shop, "name", None)),
        "description": getattr(shop, "description", None),
        "image_url": getattr(shop, "image_url", None),
        "is_active": bool(getattr(shop, "is_active", True)),
        "created_at": shop.created_at.isoformat() if getattr(shop, "created_at", None) else None,
    }


def _product_payload(
    product: MarketplaceProduct,
    *,
    playback_expires_seconds: int = 600,
) -> Dict[str, Any]:
    image_url = getattr(product, "image_url", None)
    if is_vault_private_media_reference(image_url):
        try:
            image_url = create_presigned_download(image_url, expires=playback_expires_seconds)
        except StorageServiceError:
            image_url = None
    video_url = getattr(product, "video_url", None)
    if is_vault_private_video_reference(video_url):
        try:
            video_url = create_presigned_download(
                video_url,
                expires=playback_expires_seconds,
            )
        except StorageServiceError:
            video_url = None
    return {
        "id": int(product.id),
        "shop_id": int(product.shop_id),
        "clan_id": int(product.clan_id),
        "seller_user_id": int(product.seller_user_id),
        "name": _safe_str(getattr(product, "name", None)),
        "description": getattr(product, "description", None),
        "price": getattr(product, "price", None),
        "currency": getattr(product, "currency", None),
        "pipeline_credit_price": getattr(product, "pipeline_credit_price", None),
        "image_url": image_url,
        "video_url": video_url,
        "visibility_mode": _safe_str(getattr(product, "visibility_mode", None), VISIBILITY_VAULT),
        "is_active": bool(getattr(product, "is_active", True)),
        "created_at": product.created_at.isoformat() if getattr(product, "created_at", None) else None,
    }


def _link_status(
    db: Session,
    *,
    link: VaultAccessLink,
    shop: Optional[MarketplaceShop] = None,
    ignore_view_limit: bool = False,
) -> str:
    current_time = _now_utc()

    raw_status = _safe_str(getattr(link, "status", None), "active").lower()
    if raw_status == "revoked" or getattr(link, "revoked_at", None) is not None:
        return "revoked"

    expires_at = _to_aware(getattr(link, "expires_at", None))
    if expires_at is not None and expires_at < current_time:
        return "expired"

    max_views = getattr(link, "max_views", None)
    views_used = int(getattr(link, "views_used", 0) or 0)
    if not ignore_view_limit and max_views is not None and views_used >= int(max_views):
        return "exhausted"

    shop_row = shop
    if shop_row is None:
        shop_row = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(link.shop_id))
            .first()
        )

    if not shop_row or not bool(getattr(shop_row, "is_active", True)):
        return "shop_inactive"

    clan_id = getattr(shop_row, "clan_id", None)
    if clan_id is not None:
        feature_mode, domain = community_domain_feature_mode_for_clan(
            db,
            clan_id=int(clan_id),
            feature_key=COMMUNITY_DOMAIN_FEATURE_VAULT,
            default="admin_only",
        )
        if domain is not None and feature_mode == COMMUNITY_DOMAIN_FEATURE_MODE_OFF:
            return "domain_vault_disabled"

    product_id = getattr(link, "product_id", None)
    block_id = getattr(link, "block_id", None)
    if product_id is None:
        return "product_inactive"
    block: Optional[VaultBlock] = None
    if block_id is not None:
        block = db.get(VaultBlock, int(block_id))
        if (
            block is None
            or int(block.shop_id) != int(link.shop_id)
            or _safe_str(getattr(block, "state", None)) != "active"
        ):
            return "block_inactive"

    product = _vault_product_for_link_scope(
        db,
        shop_id=int(link.shop_id),
        product_id=int(product_id),
    )
    if product is None:
        return "product_inactive"
    if block is None:
        block = find_vault_block_for_product(db, product_id=int(product_id))
    if (
        block is None
        or _safe_str(getattr(block, "state", None)) != "active"
        or getattr(block, "product_id", None) is None
        or int(block.product_id) != int(product_id)
    ):
        return "block_inactive"

    if not has_active_feature(
        db,
        owner_user_id=int(link.owner_user_id),
        feature_code=FEATURE_VAULT_SLOT,
        shop_id=int(link.shop_id),
    ):
        return "subscription_inactive"

    return "active"


def get_vault_link_by_id(
    db: Session,
    *,
    link_id: int,
) -> Optional[VaultAccessLink]:
    return (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.id == int(link_id))
        .first()
    )


def get_vault_link_by_token(
    db: Session,
    *,
    token: str,
    lock_for_update: bool = False,
) -> Optional[VaultAccessLink]:
    query = (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.token == _safe_str(token))
    )
    if lock_for_update:
        query = query.with_for_update()
    return query.first()


def vault_access_allows_shop_voice(
    db: Session,
    *,
    token: str,
    shop_id: int,
) -> bool:
    link = get_vault_link_by_token(db, token=_safe_str(token))
    if link is None or int(link.shop_id) != int(shop_id):
        return False
    shop = db.get(MarketplaceShop, int(shop_id))
    return _link_status(db, link=link, shop=shop) == "active"


def list_vault_links_for_shop(
    db: Session,
    *,
    shop_id: int,
) -> List[VaultAccessLink]:
    return (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.shop_id == int(shop_id))
        .order_by(VaultAccessLink.created_at.desc(), VaultAccessLink.id.desc())
        .all()
    )


def _active_vault_product_count(
    db: Session,
    *,
    shop_id: int,
) -> int:
    return (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(shop_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceProduct.visibility_mode == VISIBILITY_VAULT)
        .count()
    )


def _vault_product_for_link_scope(
    db: Session,
    *,
    shop_id: int,
    product_id: Optional[int],
) -> Optional[MarketplaceProduct]:
    if product_id is None:
        return None
    return (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .filter(MarketplaceProduct.shop_id == int(shop_id))
        .filter(MarketplaceProduct.visibility_mode == VISIBILITY_VAULT)
        .filter(MarketplaceProduct.is_active.is_(True))
        .first()
    )


def _vault_transaction_expiry() -> datetime:
    return _now_utc() + timedelta(minutes=VAULT_TRANSACTION_TOKEN_MINUTES)


def _issue_vault_transaction_token(
    *,
    token_type: str,
    link: VaultAccessLink,
    buyer_user_id: Optional[int] = None,
) -> tuple[str, datetime]:
    expires_at = _vault_transaction_expiry()
    claims: Dict[str, Any] = {
        "token_type": token_type,
        "vault_link_id": int(link.id),
        "shop_id": int(link.shop_id),
        "product_id": int(link.product_id),
        "block_id": int(link.block_id),
    }
    if buyer_user_id is not None:
        claims["buyer_user_id"] = int(buyer_user_id)
    return (
        create_access_token(
            claims,
            expires_delta=timedelta(minutes=VAULT_TRANSACTION_TOKEN_MINUTES),
        ),
        expires_at,
    )


def _decode_vault_transaction_token(
    value: str,
    *,
    expected_type: str,
) -> Dict[str, Any]:
    token = _safe_str(value)
    if not token:
        raise ValueError("Vault transaction access is required")
    try:
        claims = decode_token(token)
    except (JWTError, RuntimeError, TypeError, ValueError) as exc:
        raise ValueError("Vault transaction access is invalid or expired") from exc
    if _safe_str(claims.get("token_type")) != expected_type:
        raise ValueError("Vault transaction access is invalid")
    return claims


def _required_claim_int(claims: Dict[str, Any], key: str) -> int:
    value = claims.get(key)
    if isinstance(value, bool):
        raise ValueError("Vault transaction access is invalid")
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("Vault transaction access is invalid") from exc
    if parsed <= 0:
        raise ValueError("Vault transaction access is invalid")
    return parsed


def _vault_products_for_link(
    db: Session,
    *,
    link: VaultAccessLink,
) -> List[MarketplaceProduct]:
    return (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(link.shop_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceProduct.visibility_mode == VISIBILITY_VAULT)
        .filter(MarketplaceProduct.id == int(link.product_id))
        .order_by(
            MarketplaceProduct.created_at.desc(),
            MarketplaceProduct.id.desc(),
        )
        .all()
    )


def _vault_access_payload(
    *,
    db: Session,
    link: VaultAccessLink,
    shop: Optional[MarketplaceShop],
    products: List[MarketplaceProduct],
) -> Dict[str, Any]:
    expires_at = _to_aware(getattr(link, "expires_at", None))
    playback_expires_seconds = 600
    if expires_at is not None:
        playback_expires_seconds = max(1, min(600, int((expires_at - _now_utc()).total_seconds())))
    return {
        "ok": True,
        "status": "active",
        "detail": "Vault access active.",
        "token": link.token,
        "product_id": int(link.product_id),
        "block_id": int(link.block_id),
        "shop": _shop_payload(shop) if shop else None,
        "vault_welcome_message": (
            getattr(shop, "vault_welcome_message", None) if shop else None
        ),
        "voice": (
            shop_voice_payload(
                db,
                parent_kind=SHOP_VOICE_VAULT_WELCOME,
                parent_id=int(link.shop_id),
            )
            if shop
            else None
        ),
        "products": [
            _product_payload(
                product,
                playback_expires_seconds=playback_expires_seconds,
            )
            for product in products
        ],
        "restrictions": {
            "allow_download": bool(getattr(link, "allow_download", False)),
            "allow_print": bool(getattr(link, "allow_print", False)),
            "allow_reshare": bool(getattr(link, "allow_reshare", False)),
            "watermark_enabled": bool(getattr(link, "watermark_enabled", True)),
        },
        "expires_at": (
            link.expires_at.isoformat()
            if getattr(link, "expires_at", None)
            else None
        ),
        "max_views": getattr(link, "max_views", None),
        "views_used": int(getattr(link, "views_used", 0) or 0),
        "last_opened_at": (
            link.last_opened_at.isoformat()
            if getattr(link, "last_opened_at", None)
            else None
        ),
        "api_view_url": f"/marketplace/vault-access/{link.token}",
        "frontend_hint_path": f"/vault/{link.token}",
    }


def resume_vault_transaction_access(
    db: Session,
    *,
    token: str,
    continuation_token: str,
    buyer_user_id: int,
) -> Dict[str, Any]:
    claims = _decode_vault_transaction_token(
        continuation_token,
        expected_type=VAULT_OPEN_CONTINUATION_TOKEN_TYPE,
    )
    link = get_vault_link_by_id(
        db,
        link_id=_required_claim_int(claims, "vault_link_id"),
    )
    if not link or not secrets.compare_digest(_safe_str(link.token), _safe_str(token)):
        raise ValueError("Vault transaction access does not match this link")

    expected_scope = {
        "shop_id": int(link.shop_id),
        "product_id": int(link.product_id),
        "block_id": int(link.block_id),
    }
    if any(
        _required_claim_int(claims, key) != expected
        for key, expected in expected_scope.items()
    ):
        raise ValueError("Vault transaction access scope does not match")

    shop = db.get(MarketplaceShop, int(link.shop_id))
    status = _link_status(
        db,
        link=link,
        shop=shop,
        ignore_view_limit=True,
    )
    if status != "active":
        raise ValueError(f"Vault transaction access is no longer available: {status}")

    products = _vault_products_for_link(db, link=link)
    if len(products) != 1:
        raise ValueError("Vault product is no longer available")

    purchase_token, purchase_expires_at = _issue_vault_transaction_token(
        token_type=VAULT_PURCHASE_ACCESS_TOKEN_TYPE,
        link=link,
        buyer_user_id=int(buyer_user_id),
    )
    result = _vault_access_payload(db=db, link=link, shop=shop, products=products)
    result.update(
        {
            "purchase_access_token": purchase_token,
            "purchase_access_expires_at": purchase_expires_at.isoformat(),
        }
    )
    return result


def resolve_vault_purchase_access(
    db: Session,
    *,
    purchase_access_token: str,
    buyer_user_id: int,
    product_id: int,
    shop_id: int,
) -> MarketplaceProduct:
    claims = _decode_vault_transaction_token(
        purchase_access_token,
        expected_type=VAULT_PURCHASE_ACCESS_TOKEN_TYPE,
    )
    if _required_claim_int(claims, "buyer_user_id") != int(buyer_user_id):
        raise ValueError("Vault transaction access belongs to another member")
    if (
        _required_claim_int(claims, "product_id") != int(product_id)
        or _required_claim_int(claims, "shop_id") != int(shop_id)
    ):
        raise ValueError("Vault transaction access does not match this product")

    link = get_vault_link_by_id(
        db,
        link_id=_required_claim_int(claims, "vault_link_id"),
    )
    if not link:
        raise ValueError("Vault transaction access link was not found")
    if (
        int(link.product_id) != int(product_id)
        or int(link.shop_id) != int(shop_id)
        or _required_claim_int(claims, "block_id") != int(link.block_id)
    ):
        raise ValueError("Vault transaction access scope does not match")

    shop = db.get(MarketplaceShop, int(link.shop_id))
    status = _link_status(
        db,
        link=link,
        shop=shop,
        ignore_view_limit=True,
    )
    if status != "active":
        raise ValueError(f"Vault transaction access is no longer available: {status}")

    product = _vault_product_for_link_scope(
        db,
        shop_id=int(link.shop_id),
        product_id=int(link.product_id),
    )
    if product is None:
        raise ValueError("Vault product is no longer available")
    return product


def create_vault_access_link(
    db: Session,
    *,
    shop_id: int,
    owner_user_id: int,
    product_id: Optional[int] = None,
    expires_at: Optional[datetime] = None,
    max_views: Optional[int] = None,
    allow_download: bool = False,
    allow_print: bool = False,
    allow_reshare: bool = False,
    watermark_enabled: bool = True,
    commit: bool = True,
    refresh: bool = True,
) -> VaultAccessLink:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not shop:
        raise ValueError("Shop not found")

    if int(shop.owner_user_id) != int(owner_user_id):
        raise ValueError("Only the shop owner can create Vault access links")

    if not bool(getattr(shop, "is_active", True)):
        raise ValueError("Shop is inactive")

    if _active_vault_product_count(db, shop_id=int(shop_id)) <= 0:
        raise ValueError("No active Vault products exist for this shop")

    if product_id is None:
        raise ValueError("Vault link must point to one selected private block")

    scoped_product = _vault_product_for_link_scope(
        db,
        shop_id=int(shop_id),
        product_id=int(product_id),
    )
    if scoped_product is None:
        raise ValueError("Vault link must point to an active private offer in this shop")

    scoped_block = find_vault_block_for_product(db, product_id=int(scoped_product.id))
    if (
        scoped_block is None
        or int(scoped_block.shop_id) != int(shop_id)
        or _safe_str(getattr(scoped_block, "state", None)) != "active"
    ):
        raise ValueError("Vault link must point to an active paid Vault block")

    if not has_active_feature(
        db,
        owner_user_id=int(owner_user_id),
        feature_code=FEATURE_VAULT_SLOT,
        shop_id=int(shop_id),
    ):
        raise ValueError("No active Vault slot entitlement found for this shop")

    exp = _to_aware(expires_at) or (_now_utc() + timedelta(hours=DEFAULT_LINK_EXPIRY_HOURS))
    if exp is not None and exp <= _now_utc():
        raise ValueError("expires_at must be in the future")

    token = _generate_token()
    while (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.token == token)
        .first()
        is not None
    ):
        token = _generate_token()

    if scoped_product is not None:
        active_links = (
            db.query(VaultAccessLink)
            .filter(VaultAccessLink.shop_id == int(shop_id))
            .filter(VaultAccessLink.product_id == int(scoped_product.id))
            .filter(VaultAccessLink.status == "active")
            .all()
        )
        for existing in active_links:
            existing.status = "revoked"
            existing.revoked_at = _now_utc()
            db.add(existing)

        active_block_links = (
            db.query(VaultAccessLink)
            .filter(VaultAccessLink.shop_id == int(shop_id))
            .filter(VaultAccessLink.block_id == int(scoped_block.id))
            .filter(VaultAccessLink.status == "active")
            .all()
        )
        for existing in active_block_links:
            existing.status = "revoked"
            existing.revoked_at = _now_utc()
            db.add(existing)

    row = VaultAccessLink(
        shop_id=int(shop_id),
        product_id=int(scoped_product.id) if scoped_product is not None else None,
        block_id=int(scoped_block.id),
        owner_user_id=int(owner_user_id),
        token=token,
        status="active",
        expires_at=exp,
        max_views=int(max_views) if max_views is not None else None,
        views_used=0,
        allow_download=bool(allow_download),
        allow_print=bool(allow_print),
        allow_reshare=bool(allow_reshare),
        watermark_enabled=bool(watermark_enabled),
        revoked_at=None,
        last_opened_at=None,
    )

    db.add(row)
    if commit:
        db.commit()
        if refresh:
            db.refresh(row)
    else:
        db.flush()
        if refresh:
            db.refresh(row)

    return row


def revoke_vault_access_link(
    db: Session,
    *,
    link: VaultAccessLink,
    commit: bool = True,
    refresh: bool = True,
) -> VaultAccessLink:
    link.status = "revoked"
    link.revoked_at = _now_utc()
    db.add(link)

    if commit:
        db.commit()
        if refresh:
            db.refresh(link)
    else:
        db.flush()
        if refresh:
            db.refresh(link)

    return link


def extend_vault_access_link(
    db: Session,
    *,
    link: VaultAccessLink,
    expires_at: datetime,
    commit: bool = True,
    refresh: bool = True,
) -> VaultAccessLink:
    exp = _to_aware(expires_at)
    if exp is None or exp <= _now_utc():
        raise ValueError("expires_at must be in the future")

    link.expires_at = exp
    if _safe_str(getattr(link, "status", None), "active").lower() == "revoked":
        link.status = "active"
        link.revoked_at = None

    db.add(link)

    if commit:
        db.commit()
        if refresh:
            db.refresh(link)
    else:
        db.flush()
        if refresh:
            db.refresh(link)

    return link


def resolve_vault_access_view(
    db: Session,
    *,
    token: str,
    increment_view: bool = True,
) -> Dict[str, Any]:
    link = get_vault_link_by_token(
        db,
        token=_safe_str(token),
        lock_for_update=increment_view,
    )
    if not link:
        log_vault_access(db, link=None, token=token, result="not_found")
        db.commit()
        return {
            "ok": False,
            "status": "not_found",
            "detail": "Vault access link not found.",
        }

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(link.shop_id))
        .first()
    )

    status = _link_status(db, link=link, shop=shop)
    if status != "active":
        log_vault_access(db, link=link, token=token, result=status)
        db.commit()
        return {
            "ok": False,
            "status": status,
            "detail": {
                "revoked": "This Vault access link has been revoked.",
                "expired": "This Vault access link has expired.",
                "exhausted": "This Vault access link has reached its view limit.",
                "subscription_inactive": "Vault subscription is inactive for this shop.",
                "domain_vault_disabled": "Vault is not enabled for this Community Domain.",
                "shop_inactive": "This shop is not currently active.",
                "block_inactive": "This private Vault block is no longer active.",
                "product_inactive": "This private Vault block is no longer available.",
            }.get(status, "Vault access is not available."),
            "restrictions": {
                "allow_download": bool(getattr(link, "allow_download", False)),
                "allow_print": bool(getattr(link, "allow_print", False)),
                "allow_reshare": bool(getattr(link, "allow_reshare", False)),
                "watermark_enabled": bool(getattr(link, "watermark_enabled", True)),
            },
            "expires_at": link.expires_at.isoformat() if getattr(link, "expires_at", None) else None,
            "max_views": getattr(link, "max_views", None),
            "views_used": int(getattr(link, "views_used", 0) or 0),
        }

    if not increment_view:
        return {
            "ok": True,
            "status": "active",
            "detail": "Vault access active. Open the link to view its private content.",
            "token": link.token,
            "product_id": int(link.product_id) if getattr(link, "product_id", None) is not None else None,
            "block_id": int(link.block_id) if getattr(link, "block_id", None) is not None else None,
            "shop": _shop_payload(shop) if shop else None,
            "restrictions": {
                "allow_download": bool(getattr(link, "allow_download", False)),
                "allow_print": bool(getattr(link, "allow_print", False)),
                "allow_reshare": bool(getattr(link, "allow_reshare", False)),
                "watermark_enabled": bool(getattr(link, "watermark_enabled", True)),
            },
            "expires_at": link.expires_at.isoformat() if getattr(link, "expires_at", None) else None,
            "max_views": getattr(link, "max_views", None),
            "views_used": int(getattr(link, "views_used", 0) or 0),
        }

    link.views_used = int(getattr(link, "views_used", 0) or 0) + 1
    link.last_opened_at = _now_utc()
    db.add(link)
    log_vault_access(db, link=link, token=token, result="opened")

    products = _vault_products_for_link(db, link=link)
    db.commit()
    db.refresh(link)

    continuation_token, continuation_expires_at = _issue_vault_transaction_token(
        token_type=VAULT_OPEN_CONTINUATION_TOKEN_TYPE,
        link=link,
    )
    result = _vault_access_payload(db=db, link=link, shop=shop, products=products)
    result.update(
        {
            "transaction_continuation_token": continuation_token,
            "transaction_continuation_expires_at": (
                continuation_expires_at.isoformat()
            ),
        }
    )
    return result
