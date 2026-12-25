# app/api/routes/admin_repayments.py
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import User

from app.schemas.admin_repayments import AdminRepaymentConfirmIn

router = APIRouter(prefix="/admin/repayments", tags=["admin"])


def _is_admin(user: Any) -> bool:
    if user is None:
        return False
    if getattr(user, "is_admin", False) is True:
        return True
    role = str(getattr(user, "role", "") or "").lower()
    return role == "admin"


def _require_admin(user: Any) -> None:
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin access required")


@router.post("/loans/{loan_id}/confirm")
def confirm_manual_repayment(
    loan_id: int,
    payload: AdminRepaymentConfirmIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Manual repayment confirmation is intentionally fail-closed."""
    _require_admin(current_user)
    raise HTTPException(
        status_code=409,
        detail=(
            "An administrator note cannot settle a repayment. "
            "Only a trusted bank/provider event matched by reconciliation can apply it."
        ),
    )
