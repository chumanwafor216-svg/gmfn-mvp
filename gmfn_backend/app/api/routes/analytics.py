from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.deps import get_db
from app.db.models import ClanMembership, Loan, User

from app.schemas.analytics import (
    InviteAnalyticsOut,
    RecentInviteJoinRowOut,
    TrustEventRowOut,
)
from app.services.invite_analytics_service import (
    get_invite_analytics,
    get_recent_invite_joins,
    get_trust_events_timeline,
    csv_for_recent_invite_joins,
    csv_for_trust_events,
)
from app.services.evidence_pack_pdf_service import build_clan_evidence_pack_pdf
from app.services.loan_evidence_pack_pdf_service import build_loan_evidence_pack_pdf
from app.services.demand_intelligence_service import (
    build_command_centre_intelligence_for_community,
    build_demand_intelligence_for_community,
)

router = APIRouter(prefix="/analytics", tags=["analytics"])


def _ensure_clan_admin_or_platform_admin(db: Session, *, current_user: User, clan_id: int) -> None:
    is_platform_admin = str(getattr(current_user, "role", "") or "").lower() == "admin"
    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    is_community_admin = bool(membership) and str(getattr(membership, "role", "") or "").lower() == "admin"
    if not (is_platform_admin or is_community_admin):
        raise HTTPException(status_code=403, detail="Community admin or platform admin only")


def _active_clan_membership(db: Session, *, current_user: User, clan_id: int) -> ClanMembership | None:
    return (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )


def _demand_intelligence_visibility_user_id(
    db: Session,
    *,
    current_user: User,
    clan_id: int,
) -> int:
    membership = _active_clan_membership(db, current_user=current_user, clan_id=clan_id)
    if membership:
        return int(current_user.id)

    is_platform_admin = str(getattr(current_user, "role", "") or "").lower() == "admin"
    if not is_platform_admin:
        raise HTTPException(status_code=403, detail="Community admin or platform admin only")

    row = (
        db.query(ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.id.asc())
        .first()
    )
    if row:
        return int(row[0])
    return int(current_user.id)


def _ensure_can_view_loan_evidence(db: Session, *, current_user: User, loan: Loan) -> None:
    is_platform_admin = str(getattr(current_user, "role", "") or "").lower() == "admin"
    if is_platform_admin:
        return

    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.clan_id == int(loan.clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership:
        raise HTTPException(status_code=403, detail="Not allowed")

    is_owner = int(getattr(loan, "borrower_user_id", 0) or 0) == int(current_user.id)
    is_community_admin = str(getattr(membership, "role", "") or "").lower() == "admin"
    if not (is_owner or is_community_admin):
        raise HTTPException(status_code=403, detail="Not allowed")


def _ensure_can_view_complete_loan_evidence(db: Session, *, current_user: User, loan: Loan) -> None:
    _ensure_clan_admin_or_platform_admin(db, current_user=current_user, clan_id=int(loan.clan_id))


@router.get("/clans/{clan_id}/invites", response_model=InviteAnalyticsOut)
def clan_invite_analytics(
    clan_id: int,
    from_dt: Optional[datetime] = None,
    to_dt: Optional[datetime] = None,
    top_n: int = 10,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    return get_invite_analytics(db, clan_id=clan_id, from_dt=from_dt, to_dt=to_dt, top_n=top_n)


@router.get("/clans/{clan_id}/invites/recent-joins", response_model=list[RecentInviteJoinRowOut])
def clan_recent_invite_joins(
    clan_id: int,
    limit: int = 50,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    limit = max(1, min(int(limit), 500))
    return get_recent_invite_joins(db, clan_id=clan_id, limit=limit)


@router.get("/clans/{clan_id}/trust-events", response_model=list[TrustEventRowOut])
def clan_trust_events(
    clan_id: int,
    limit: int = 100,
    event_type: Optional[str] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    limit = max(1, min(int(limit), 1000))
    return get_trust_events_timeline(db, clan_id=clan_id, limit=limit, event_type=event_type)


@router.get("/clans/{clan_id}/demand-intelligence", response_model=dict[str, Any])
def community_demand_intelligence(
    clan_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    visibility_user_id = _demand_intelligence_visibility_user_id(
        db,
        current_user=user,
        clan_id=int(clan_id),
    )
    return build_demand_intelligence_for_community(
        db,
        current_user_id=int(visibility_user_id),
        clan_id=int(clan_id),
    )


@router.get("/clans/{clan_id}/command-intelligence", response_model=dict[str, Any])
def community_command_centre_intelligence(
    clan_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    visibility_user_id = _demand_intelligence_visibility_user_id(
        db,
        current_user=user,
        clan_id=int(clan_id),
    )
    return build_command_centre_intelligence_for_community(
        db,
        current_user_id=int(visibility_user_id),
        clan_id=int(clan_id),
    )


@router.get("/clans/{clan_id}/invites/recent-joins.csv")
def export_recent_invite_joins_csv(
    clan_id: int,
    limit: int = 200,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    limit = max(1, min(int(limit), 2000))
    rows = get_recent_invite_joins(db, clan_id=clan_id, limit=limit)
    csv_text = csv_for_recent_invite_joins(rows)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="gsn-community-{clan_id}-recent-invite-joins.csv"'
        },
    )


@router.get("/clans/{clan_id}/trust-events.csv")
def export_trust_events_csv(
    clan_id: int,
    limit: int = 500,
    event_type: Optional[str] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    limit = max(1, min(int(limit), 5000))
    rows = get_trust_events_timeline(db, clan_id=clan_id, limit=limit, event_type=event_type)
    csv_text = csv_for_trust_events(rows)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="gsn-community-{clan_id}-trust-events.csv"'},
    )


@router.get("/clans/{clan_id}/evidence-pack.pdf")
def evidence_pack_pdf(
    clan_id: int,
    redact: bool = True,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _ensure_clan_admin_or_platform_admin(db, current_user=user, clan_id=int(clan_id))
    pdf_bytes = build_clan_evidence_pack_pdf(db, clan_id=clan_id, redact=True)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="gsn-community-{clan_id}-evidence-pack.pdf"'},
    )

@router.get("/loans/{loan_id}/evidence-pack.pdf")
def loan_evidence_pack_pdf(
    loan_id: int,
    redact: bool = True,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    loan = db.get(Loan, int(loan_id))
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    _ensure_can_view_loan_evidence(db, current_user=user, loan=loan)
    if not redact:
        _ensure_can_view_complete_loan_evidence(db, current_user=user, loan=loan)
    pdf_bytes = build_loan_evidence_pack_pdf(db, loan_id=loan_id, redact=True)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="gsn-loan-{loan_id}-evidence-pack.pdf"'},
    )
