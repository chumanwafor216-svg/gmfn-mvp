from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import User
from app.schemas.institution_verification import (
    InstitutionVerificationRequestCreate,
    InstitutionVerificationReviewAction,
    InstitutionVerificationTaskResponse,
)
from app.services.entrepreneur_market_service import EntrepreneurMarketError
from app.services.institution_verification_service import (
    _private_request_item,
    create_verification_request,
    list_open_verification_reviews,
    list_officer_tasks,
    list_requester_verifications,
    public_verification_outcome,
    respond_to_verification_task,
    review_verification_outcome,
)


router = APIRouter(prefix="/institution-verifications", tags=["institution-verifications"])
public_router = APIRouter(tags=["institution-verifications-public"])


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
                "code": "institution_verification_conflict",
                "message": "This verification action conflicts with the current request state.",
            },
        ) from exc


def _is_admin(user: User) -> bool:
    return str(getattr(user, "role", "") or "").strip().lower() == "admin"


@router.post("/requests", status_code=201)
def create_institution_verification_request(
    payload: InstitutionVerificationRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        request = create_verification_request(
            db,
            requester_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(request)
        return {"request": _private_request_item(db, request)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/my-requests")
def get_my_institution_verification_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        items = list_requester_verifications(db, requester_user_id=current_user.id)
        db.commit()
        return {"items": items, "count": len(items)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/tasks")
def get_my_institution_verification_tasks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        items = list_officer_tasks(db, officer_user_id=current_user.id)
        db.commit()
        return {"items": items, "count": len(items)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/reviews")
def get_open_institution_verification_reviews(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        items = list_open_verification_reviews(
            db,
            actor_is_admin=_is_admin(current_user),
        )
        db.commit()
        return {"items": items, "count": len(items)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/tasks/{request_public_id}/respond")
def answer_institution_verification_task(
    request_public_id: str,
    payload: InstitutionVerificationTaskResponse,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        request = respond_to_verification_task(
            db,
            request_public_id=request_public_id,
            officer_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(request)
        return {"request": _private_request_item(db, request)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/{request_public_id}/review")
def review_institution_verification(
    request_public_id: str,
    payload: InstitutionVerificationReviewAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        request = review_verification_outcome(
            db,
            request_public_id=request_public_id,
            actor_user_id=current_user.id,
            actor_is_admin=_is_admin(current_user),
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(request)
        return {"request": _private_request_item(db, request)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@public_router.get("/verify/institution-certificate/{public_token}")
def get_public_institution_verification(
    public_token: str,
    db: Session = Depends(get_db),
):
    try:
        outcome = public_verification_outcome(db, public_token=public_token)
        db.commit()
        return outcome
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)
