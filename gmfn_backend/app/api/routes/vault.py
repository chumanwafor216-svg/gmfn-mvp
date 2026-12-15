from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplaceShop, User
from app.services.vault_domain_service import vault_status_for_shop
from app.services.shop_voice_service import SHOP_VOICE_VAULT_WELCOME, shop_voice_payload


router = APIRouter(prefix="/vault", tags=["vault"])


def _is_admin(user: Any) -> bool:
    return str(getattr(user, "role", "") or "").strip().lower() == "admin"


def _require_shop_owner(db: Session, *, shop_id: int, current_user: User) -> MarketplaceShop:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    if int(shop.owner_user_id) != int(current_user.id) and not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Only the shop owner can manage Vault")
    return shop


@router.get("/shops/{shop_id}/status")
def get_vault_shop_status(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = _require_shop_owner(db, shop_id=int(shop_id), current_user=current_user)
    out = vault_status_for_shop(
        db,
        shop_id=int(shop.id),
        owner_user_id=int(shop.owner_user_id),
    )
    out["voice"] = shop_voice_payload(
        db,
        parent_kind=SHOP_VOICE_VAULT_WELCOME,
        parent_id=int(shop.id),
    )
    db.commit()
    return out
