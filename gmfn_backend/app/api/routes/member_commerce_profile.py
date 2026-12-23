from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplaceMemberRecurringNeed, User
from app.schemas.member_commerce import MemberCommerceProfilePatch, SupplierSeekingOut
from app.services.member_commerce_profile_service import (
    get_member_commerce_profile,
    replace_member_commerce_profile,
    resolve_member_clan_id,
)
from app.services.demand_supply_intelligence_service import find_suppliers_for_recurring_need


router = APIRouter(prefix="/member-commerce-profile", tags=["member-commerce-profile"])


@router.get("/me", response_model=dict[str, Any])
def get_my_member_commerce_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_member_commerce_profile(db, user_id=int(current_user.id))


@router.patch("/me", response_model=dict[str, Any])
def update_my_member_commerce_profile(
    payload: MemberCommerceProfilePatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = replace_member_commerce_profile(
        db,
        user=current_user,
        payload=payload,
    )
    db.commit()
    return result


@router.post("/me/recurring-needs/{need_id}/seek-suppliers", response_model=dict[str, Any])
def confirm_recurring_need_supplier_search(
    need_id: int,
    payload: SupplierSeekingOut,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(MarketplaceMemberRecurringNeed)
        .filter(
            MarketplaceMemberRecurringNeed.id == int(need_id),
            MarketplaceMemberRecurringNeed.user_id == int(current_user.id),
        )
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Recurring need not found")
    resolve_member_clan_id(db, user_id=int(current_user.id), requested=int(row.clan_id))
    row.seeking_suppliers = bool(payload.seeking_suppliers)
    db.add(row)
    db.commit()
    supplier_options = (
        find_suppliers_for_recurring_need(
            db,
            need_id=int(row.id),
            current_user_id=int(current_user.id),
        )
        if row.seeking_suppliers
        else []
    )
    return {
        "ok": True,
        "need_id": int(row.id),
        "seeking_suppliers": bool(row.seeking_suppliers),
        "supplier_option_count": len(supplier_options),
        "supplier_options": supplier_options,
        "message": (
            "Supplier search confirmed. GSN found eligible options without creating a public DemandBox request."
            if row.seeking_suppliers
            else "Supplier search paused. This recurring need remains private to your profile."
        ),
    }
