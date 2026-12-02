from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.roles import require_admin
from app.db.database import get_db
from app.db.models import User
from app.schemas.entrepreneur_market import (
    EntrepreneurMarketEntryCreate,
    EntrepreneurMarketEntryStatusUpdate,
    EntrepreneurMarketLinkCreate,
    EntrepreneurMarketPublicationDraftCreate,
    EntrepreneurMarketPublicationPublish,
    InstitutionProfileUpsert,
)
from app.services.entrepreneur_market_service import (
    EntrepreneurMarketError,
    change_publication_status,
    create_entry,
    create_link,
    create_publication_draft,
    get_entry_detail,
    list_entries,
    publish_publication,
    serialize_entry,
    serialize_institution_profile,
    serialize_link,
    serialize_publication,
    update_entry_status,
    upsert_institution_profile,
)


router = APIRouter(prefix="/entrepreneur-market", tags=["entrepreneur-market"])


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
                "code": "entrepreneur_market_conflict",
                "message": "The requested identity record conflicts with an existing record.",
            },
        ) from exc


@router.post("/entries", status_code=201)
def admin_create_entry(
    payload: EntrepreneurMarketEntryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        entry = create_entry(db, actor_user_id=current_user.id, **payload.model_dump())
        _commit_or_conflict(db)
        db.refresh(entry)
        return {"entry": serialize_entry(entry)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.get("/entries")
def admin_list_entries(
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_admin),
):
    try:
        items = list_entries(db)
        return {"items": [serialize_entry(item) for item in items], "count": len(items)}
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.get("/entries/{entry_public_id}")
def admin_get_entry(
    entry_public_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_admin),
):
    try:
        return get_entry_detail(db, public_id=entry_public_id)
    except EntrepreneurMarketError as exc:
        _raise_service_error(exc)


@router.patch("/entries/{entry_public_id}/status")
def admin_update_entry_status(
    entry_public_id: str,
    payload: EntrepreneurMarketEntryStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        entry = update_entry_status(
            db,
            public_id=entry_public_id,
            status=payload.status,
            actor_user_id=current_user.id,
        )
        _commit_or_conflict(db)
        db.refresh(entry)
        return {"entry": serialize_entry(entry)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/entries/{entry_public_id}/publications", status_code=201)
def admin_create_publication_draft(
    entry_public_id: str,
    payload: EntrepreneurMarketPublicationDraftCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        publication = create_publication_draft(
            db,
            entry_public_id=entry_public_id,
            actor_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(publication)
        return {"publication": serialize_publication(publication)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/publications/{publication_public_id}/publish")
def admin_publish_publication(
    publication_public_id: str,
    payload: EntrepreneurMarketPublicationPublish,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        publication = publish_publication(
            db,
            publication_public_id=publication_public_id,
            actor_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(publication)
        return {"publication": serialize_publication(publication)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/publications/{publication_public_id}/suspend")
def admin_suspend_publication(
    publication_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        publication = change_publication_status(
            db,
            publication_public_id=publication_public_id,
            status="suspended",
            actor_user_id=current_user.id,
        )
        _commit_or_conflict(db)
        db.refresh(publication)
        return {"publication": serialize_publication(publication)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/publications/{publication_public_id}/withdraw")
def admin_withdraw_publication(
    publication_public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        publication = change_publication_status(
            db,
            publication_public_id=publication_public_id,
            status="withdrawn",
            actor_user_id=current_user.id,
        )
        _commit_or_conflict(db)
        db.refresh(publication)
        return {"publication": serialize_publication(publication)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.post("/entries/{entry_public_id}/links", status_code=201)
def admin_create_link(
    entry_public_id: str,
    payload: EntrepreneurMarketLinkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        link = create_link(
            db,
            entry_public_id=entry_public_id,
            actor_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(link)
        return {"link": serialize_link(link)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)


@router.put("/entries/{entry_public_id}/institution-profile")
def admin_upsert_institution_profile(
    entry_public_id: str,
    payload: InstitutionProfileUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        profile = upsert_institution_profile(
            db,
            entry_public_id=entry_public_id,
            actor_user_id=current_user.id,
            **payload.model_dump(),
        )
        _commit_or_conflict(db)
        db.refresh(profile)
        return {"institution_profile": serialize_institution_profile(profile)}
    except EntrepreneurMarketError as exc:
        db.rollback()
        _raise_service_error(exc)
