from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.roles import require_admin
from app.db.database import get_db
from app.db.entrepreneur_market_models import EntrepreneurMarketEntry, InstitutionProfile
from app.db.institution_authority_models import InstitutionClaim
from app.db.models import User
from app.schemas.institution_authority import (
    InstitutionAuthorityStateChange,
    InstitutionClaimCreate,
    InstitutionClaimDecision,
    InstitutionOfficerInvite,
)
from app.services.entrepreneur_market_service import EntrepreneurMarketError
from app.services.institution_authority_service import (
    change_authority_state,
    invite_officer,
    list_authorities_for_claim,
    list_authorities_for_officer,
    list_claims_for_user,
    list_review_queue,
    respond_to_invitation,
    search_claimable_institutions,
    review_claim,
    serialize_authority,
    serialize_claim,
    submit_claim,
    suspend_claim,
    withdraw_claim,
)


router = APIRouter(prefix="/institution-authority", tags=["institution-authority"])


def _raise_service_error(exc: EntrepreneurMarketError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    ) from exc


def _commit_or_conflict(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "code": "institution_authority_conflict",
                "message": "This authority action conflicts with a current claim or invitation.",
            },
        ) from exc


def _claim_payload(db: Session, claim: InstitutionClaim) -> dict:
    payload = serialize_claim(claim)
    profile = db.get(InstitutionProfile, claim.institution_profile_id)
    entry = db.get(EntrepreneurMarketEntry, profile.entry_id) if profile is not None else None
    payload["institution_profile_public_id"] = profile.public_id if profile is not None else None
    payload["institution_display_name"] = (
        profile.public_display_name if profile is not None else (entry.display_name if entry is not None else None)
    )
    return payload


def _is_admin(user: User) -> bool:
    return str(getattr(user, "role", "") or "").strip().lower() == "admin"


@router.get("/institutions")
def find_claimable_institutions(
    query: str = Query(default="", max_length=160),
    limit: int = Query(default=8, ge=1, le=20),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    try:
        items = search_claimable_institutions(db, query=query, limit=limit)
        return {"items": items, "count": len(items)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.post("/claims", status_code=201)
def create_institution_claim(
    payload: InstitutionClaimCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        claim = submit_claim(db, actor_user_id=current_user.id, **payload.model_dump())
        _commit_or_conflict(db)
        db.refresh(claim)
        return {"claim": _claim_payload(db, claim)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/claims/me")
def get_my_institution_claims(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        claims = list_claims_for_user(db, user_id=current_user.id)
        return {"items": [_claim_payload(db, claim) for claim in claims], "count": len(claims)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.get("/claims/review-queue")
def get_institution_claim_review_queue(
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_admin),
):
    try:
        claims = list_review_queue(db)
        return {"items": [_claim_payload(db, claim) for claim in claims], "count": len(claims)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.post("/claims/{claim_public_id}/withdraw")
def withdraw_my_institution_claim(
    claim_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        claim = withdraw_claim(db, claim_public_id=claim_public_id, actor_user_id=current_user.id)
        _commit_or_conflict(db)
        db.refresh(claim)
        return {"claim": _claim_payload(db, claim)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/claims/{claim_public_id}/approve")
def approve_institution_claim(
    claim_public_id: str,
    payload: InstitutionClaimDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        claim = review_claim(
            db,
            claim_public_id=claim_public_id,
            reviewer_user_id=current_user.id,
            decision="approved",
            review_reference=payload.review_reference,
            reason_code=payload.reason_code,
        )
        _commit_or_conflict(db)
        db.refresh(claim)
        return {"claim": _claim_payload(db, claim)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/claims/{claim_public_id}/reject")
def reject_institution_claim(
    claim_public_id: str,
    payload: InstitutionClaimDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        claim = review_claim(
            db,
            claim_public_id=claim_public_id,
            reviewer_user_id=current_user.id,
            decision="rejected",
            review_reference=payload.review_reference,
            reason_code=payload.reason_code,
        )
        _commit_or_conflict(db)
        db.refresh(claim)
        return {"claim": _claim_payload(db, claim)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/claims/{claim_public_id}/suspend")
def suspend_approved_institution_claim(
    claim_public_id: str,
    payload: InstitutionAuthorityStateChange,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        claim = suspend_claim(
            db,
            claim_public_id=claim_public_id,
            reviewer_user_id=current_user.id,
            reason_code=payload.reason_code,
        )
        _commit_or_conflict(db)
        db.refresh(claim)
        return {"claim": _claim_payload(db, claim)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/claims/{claim_public_id}/officers", status_code=201)
def invite_institution_officer(
    claim_public_id: str,
    payload: InstitutionOfficerInvite,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        authority = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(authority)
        return {"authority": serialize_authority(db, authority)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/claims/{claim_public_id}/officers")
def get_institution_officers(
    claim_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        authorities = list_authorities_for_claim(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=current_user.id,
            actor_is_admin=_is_admin(current_user),
        )
        return {"items": [serialize_authority(db, item) for item in authorities], "count": len(authorities)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.get("/officers/me")
def get_my_institution_authorities(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        authorities = list_authorities_for_officer(db, officer_user_id=current_user.id)
        return {"items": [serialize_authority(db, item) for item in authorities], "count": len(authorities)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.post("/officers/{authority_public_id}/accept")
def accept_institution_authority(
    authority_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        authority = respond_to_invitation(
            db,
            authority_public_id=authority_public_id,
            officer_user_id=current_user.id,
            response="accepted",
        )
        _commit_or_conflict(db)
        db.refresh(authority)
        return {"authority": serialize_authority(db, authority)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/officers/{authority_public_id}/decline")
def decline_institution_authority(
    authority_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        authority = respond_to_invitation(
            db,
            authority_public_id=authority_public_id,
            officer_user_id=current_user.id,
            response="declined",
        )
        _commit_or_conflict(db)
        db.refresh(authority)
        return {"authority": serialize_authority(db, authority)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


def _change_authority(
    *,
    db: Session,
    current_user: User,
    authority_public_id: str,
    payload: InstitutionAuthorityStateChange,
    status: str,
):
    try:
        authority = change_authority_state(
            db,
            authority_public_id=authority_public_id,
            actor_user_id=current_user.id,
            actor_is_admin=_is_admin(current_user),
            status=status,
            reason_code=payload.reason_code,
        )
        _commit_or_conflict(db)
        db.refresh(authority)
        return {"authority": serialize_authority(db, authority)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/officers/{authority_public_id}/suspend")
def suspend_institution_authority(
    authority_public_id: str,
    payload: InstitutionAuthorityStateChange,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _change_authority(
        db=db,
        current_user=current_user,
        authority_public_id=authority_public_id,
        payload=payload,
        status="suspended",
    )


@router.post("/officers/{authority_public_id}/revoke")
def revoke_institution_authority(
    authority_public_id: str,
    payload: InstitutionAuthorityStateChange,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _change_authority(
        db=db,
        current_user=current_user,
        authority_public_id=authority_public_id,
        payload=payload,
        status="revoked",
    )
