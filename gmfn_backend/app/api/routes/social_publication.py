from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from typing import Any, Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.routes.share_preview import _demand_share_page_url, _demand_share_payload, _preview_payload, _share_page_url, _shop_update_page_url, _shop_update_payload
from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplaceRequest, MarketplaceShop, ShopDiaryEntry, User
from app.db.social_publication_models import SocialDataDeletionRequest, SocialOAuthSession, SocialPublication, SocialPublicationAttempt, SocialPublicationConnection, SocialPublicationSchedule
from app.services.social_publication_service import (
    PROVIDERS,
    SocialProviderError,
    begin_oauth,
    complete_oauth,
    create_publication,
    create_schedule,
    execute_publication,
    parse_meta_signed_request,
    purge_facebook_user_data,
    record_data_deletion_request,
    provider_status,
    revoke_connection,
    schedule_source_descriptor,
    select_oauth_destination,
    SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION,
    social_publication_credit_cost,
)


router = APIRouter(prefix="/social-publication", tags=["social-publication"])


class OAuthDestinationIn(BaseModel):
    session_id: int = Field(..., ge=1)
    destination_id: str = Field(..., min_length=1, max_length=160)
    destination_name: str | None = Field(default=None, max_length=200)


class PublishIn(BaseModel):
    connection_ids: list[int] = Field(..., min_length=1, max_length=10)
    idempotency_key: str = Field(..., min_length=16, max_length=160)
    message: str | None = Field(default=None, max_length=520)
    confirm_credit_cost: bool = False


class ShopDiaryPublishIn(PublishIn):
    entry_id: int = Field(..., ge=1)


class DemandPublishIn(PublishIn):
    request_id: int = Field(..., ge=1)


class ScheduleIn(BaseModel):
    connection_ids: list[int] = Field(..., min_length=1, max_length=10)
    frequency_minutes: int = Field(..., ge=60, le=10080)
    next_run_at: datetime
    enabled: bool = False
    source_type: Literal["public_shop", "shop_diary", "demand_box"] = "public_shop"
    source_id: int | None = Field(default=None, ge=1)
    confirm_credit_cost: bool = False


class ScheduleUpdateIn(BaseModel):
    enabled: bool
    confirm_credit_cost: bool = False


def _user_gmfn_id(user: User) -> str:
    value = str(getattr(user, "gmfn_id", "") or "").strip()
    if not value:
        raise HTTPException(status_code=409, detail="A GSN ID is required before sharing the public shop.")
    return value


def _require_active_public_shop(db: Session, user_id: int) -> MarketplaceShop:
    shop = db.query(MarketplaceShop).filter(
        MarketplaceShop.owner_user_id == int(user_id),
        MarketplaceShop.is_active.is_(True),
    ).order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc()).first()
    if shop is None:
        raise HTTPException(status_code=409, detail="Managed publishing is unavailable because this shop is private or withdrawn.")
    return shop


def _serialize_connection(row: SocialPublicationConnection) -> dict[str, Any]:
    return {"id": row.id, "provider": row.provider, "destination_kind": row.destination_kind, "destination_id": row.destination_id, "destination_name": row.destination_name, "status": row.status, "scopes": row.scopes, "token_expires_at": row.token_expires_at.isoformat() if row.token_expires_at else None}


async def _read_meta_signed_request(request: Request) -> str:
    body = await request.body()
    try:
        values = dict(parse_qsl(body.decode("utf-8"), keep_blank_values=True))
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="Meta callback body is invalid") from exc
    signed_request = str(values.get("signed_request") or "").strip()
    if not signed_request:
        raise HTTPException(status_code=400, detail="Meta signed_request is required")
    return signed_request


def _meta_data_deletion_url(request: Request, confirmation_code: str) -> str:
    configured = str(os.getenv("GSN_SOCIAL_DATA_DELETION_STATUS_URL") or "").strip()
    if configured:
        return configured.rstrip("/") + "/" + confirmation_code
    return str(request.url_for("social_data_deletion_status", confirmation_code=confirmation_code))


def _raise_if_credit_blocked(publication: SocialPublication) -> None:
    if publication.status == "blocked_credit":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "social_publication_credit_blocked",
                "message": "The social publication was not sent because its displayed Pipeline Credit charge could not be authorised.",
            },
        )


def _oauth_return_url(result: dict[str, Any]) -> str | None:
    target = str(
        os.getenv("GSN_SOCIAL_FRONTEND_RETURN_URL")
        or ""
    ).strip()
    if not target:
        return None
    parsed = urlsplit(target)
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query.update(
        {
            "social_oauth_provider": str(result.get("provider") or ""),
            "social_oauth_session": str(result.get("session_id") or ""),
        }
    )
    return urlunsplit(
        (
            parsed.scheme,
            parsed.netloc,
            parsed.path,
            urlencode(query),
            parsed.fragment,
        )
    )


@router.get("/providers")
def list_provider_status(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    return {
        "providers": [provider_status(provider) for provider in PROVIDERS],
        "automatic_publication_default": False,
        "credit_policy": {
            "unit": "PC",
            "per_destination": f"{SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION:.2f}",
            "description": "One full Shop page publication costs one Pipeline Credit per selected social destination for that publication.",
        },
    }


@router.get("/connect/{provider}")
def connect_provider(provider: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, str]:
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unsupported social provider")
    try:
        return {"provider": provider, "authorization_url": begin_oauth(db, user_id=int(current_user.id), provider=provider)}
    except (SocialProviderError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/oauth/{provider}/callback", response_model=None)
def oauth_callback(provider: str, state: str = Query(...), code: str = Query(...), db: Session = Depends(get_db)) -> dict[str, Any] | RedirectResponse:
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unsupported social provider")
    try:
        result = complete_oauth(db, provider=provider, state=state, code=code)
        return_url = _oauth_return_url(result)
        return RedirectResponse(return_url, status_code=303) if return_url else result
    except SocialProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/oauth/{provider}/sessions/{session_id}")
def oauth_session(provider: str, session_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    session = db.query(SocialOAuthSession).filter(
        SocialOAuthSession.id == int(session_id),
        SocialOAuthSession.provider == provider,
        SocialOAuthSession.user_id == int(current_user.id),
    ).first()
    if session is None or session.used_at is not None or session.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=404, detail="OAuth session not found or expired")
    payload = json.loads(session.candidate_json or "{}")
    return {
        "session_id": session.id,
        "provider": session.provider,
        "candidates": payload.get("candidates", []),
        "expires_at": session.expires_at.isoformat(),
    }


@router.post("/oauth/{provider}/select")
def select_provider_destination(provider: str, payload: OAuthDestinationIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unsupported social provider")
    try:
        row = select_oauth_destination(db, user_id=int(current_user.id), session_id=payload.session_id, destination_id=payload.destination_id, destination_name=payload.destination_name)
    except SocialProviderError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"connection": _serialize_connection(row)}


@router.get("/connections")
def list_connections(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    rows = db.query(SocialPublicationConnection).filter(SocialPublicationConnection.user_id == int(current_user.id)).order_by(SocialPublicationConnection.provider.asc(), SocialPublicationConnection.destination_name.asc()).all()
    return {"connections": [_serialize_connection(row) for row in rows]}


@router.delete("/connections/{connection_id}")
def disconnect(connection_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, bool]:
    return {"ok": revoke_connection(db, user_id=int(current_user.id), connection_id=connection_id)}


@router.post("/publish")
def publish_public_shop(payload: PublishIn, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    if not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed Pipeline Credit cost before publishing.")
    gmfn_id = _user_gmfn_id(current_user)
    _require_active_public_shop(db, int(current_user.id))
    try:
        source = _preview_payload(db, gmfn_id=gmfn_id, product_id=None)
        canonical_url = _share_page_url(request, gmfn_id)
        publication = create_publication(db, user_id=int(current_user.id), source_reference=f"public-shop:{gmfn_id}", canonical_url=canonical_url, title=source.get("title") or "My GSN Shop", message=payload.message or source.get("description") or "Open my GSN Shop", connection_ids=payload.connection_ids, idempotency_key=payload.idempotency_key)
        publication = execute_publication(db, publication)
        _raise_if_credit_blocked(publication)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return publication_detail(db, publication.id, current_user)


@router.post("/publish/shop-diary")
def publish_shop_diary(payload: ShopDiaryPublishIn, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    if not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed Pipeline Credit cost before publishing.")
    entry = db.query(ShopDiaryEntry).filter(
        ShopDiaryEntry.id == int(payload.entry_id),
        ShopDiaryEntry.owner_user_id == int(current_user.id),
    ).first()
    if entry is None:
        raise HTTPException(status_code=404, detail="Shop Diary entry not found")
    try:
        source = _shop_update_payload(db, entry_id=int(entry.id))
        canonical_url = _shop_update_page_url(request, int(entry.id), gsn_share="social_publication", utm_source="gsn_social")
        publication = create_publication(
            db,
            user_id=int(current_user.id),
            source_type="shop_diary",
            source_reference=f"shop-diary:{int(entry.id)}",
            canonical_url=canonical_url,
            title=source.get("title") or "GSN Shop Update",
            message=payload.message or source.get("description") or "Open this GSN Shop Update",
            connection_ids=payload.connection_ids,
            idempotency_key=payload.idempotency_key,
        )
        publication = execute_publication(db, publication)
        _raise_if_credit_blocked(publication)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return publication_detail(db, publication.id, current_user)


@router.post("/publish/demand-box")
def publish_public_demand(payload: DemandPublishIn, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    if not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed Pipeline Credit cost before publishing.")
    demand = db.query(MarketplaceRequest).filter(
        MarketplaceRequest.id == int(payload.request_id),
        MarketplaceRequest.user_id == int(current_user.id),
    ).first()
    if demand is None:
        raise HTTPException(status_code=404, detail="DemandBox request not found")
    try:
        source = _demand_share_payload(db, request_id=int(demand.id))
        canonical_url = _demand_share_page_url(request, int(demand.id))
        publication = create_publication(
            db,
            user_id=int(current_user.id),
            source_type="demand_box",
            source_reference=f"demand-box:{int(demand.id)}",
            canonical_url=canonical_url,
            title=source.get("title") or "Public DemandBox request",
            message=payload.message or source.get("description") or "Open this public GSN DemandBox request",
            connection_ids=payload.connection_ids,
            idempotency_key=payload.idempotency_key,
        )
        publication = execute_publication(db, publication)
        _raise_if_credit_blocked(publication)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return publication_detail(db, publication.id, current_user)


@router.get("/publications/{publication_id}")
def publication_detail(publication_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    publication = db.query(SocialPublication).filter(SocialPublication.id == publication_id, SocialPublication.user_id == int(current_user.id)).first()
    if publication is None:
        raise HTTPException(status_code=404, detail="Publication not found")
    attempts = db.query(SocialPublicationAttempt).filter(SocialPublicationAttempt.publication_id == publication.id).all()
    return {"id": publication.id, "source_type": publication.source_type, "status": publication.status, "idempotency_key": publication.idempotency_key, "canonical_url": publication.canonical_url, "credit_cost": f"{social_publication_credit_cost(len(attempts)):.2f}" if attempts else "0.00", "credit_unit": "PC", "attempts": [{"id": row.id, "connection_id": row.connection_id, "status": row.status, "attempt_count": row.attempt_count, "provider_post_id": row.provider_post_id, "provider_permalink": row.provider_permalink, "provider_request_id": row.provider_request_id, "last_error": row.last_error, "confirmed_at": row.confirmed_at.isoformat() if row.confirmed_at else None} for row in attempts]}


@router.post("/meta/deauthorize")
async def meta_deauthorize(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        payload = parse_meta_signed_request(await _read_meta_signed_request(request))
        deleted = purge_facebook_user_data(db, provider_subject=str(payload["user_id"]))
    except (SocialProviderError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "completed", "provider": "facebook", "deleted": deleted}


@router.post("/meta/data-deletion")
async def meta_data_deletion(request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        payload = parse_meta_signed_request(await _read_meta_signed_request(request))
        provider_subject = str(payload["user_id"])
        deleted = purge_facebook_user_data(db, provider_subject=provider_subject)
        record = record_data_deletion_request(db, provider="facebook", provider_subject=provider_subject)
    except (SocialProviderError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "url": _meta_data_deletion_url(request, record.confirmation_code),
        "confirmation_code": record.confirmation_code,
        "status": "completed",
        "deleted": deleted,
    }


@router.get("/meta/data-deletion-status/{confirmation_code}", name="social_data_deletion_status")
def social_data_deletion_status(confirmation_code: str, db: Session = Depends(get_db)) -> dict[str, str]:
    row = db.query(SocialDataDeletionRequest).filter(
        SocialDataDeletionRequest.confirmation_code == confirmation_code,
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Deletion request not found")
    return {"confirmation_code": row.confirmation_code, "provider": row.provider, "status": row.status}


@router.post("/schedules")
def create_publication_schedule(payload: ScheduleIn, request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    gmfn_id = _user_gmfn_id(current_user)
    if payload.enabled and not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed daily Pipeline Credit cost before enabling automatic sharing.")
    try:
        source_reference = f"public-shop:{gmfn_id}"
        if payload.source_type == "shop_diary":
            if payload.source_id is None:
                raise ValueError("A Shop Diary entry is required")
            entry = db.query(ShopDiaryEntry).filter(ShopDiaryEntry.id == int(payload.source_id), ShopDiaryEntry.owner_user_id == int(current_user.id)).first()
            if entry is None:
                raise ValueError("Shop Diary entry not found")
            source = _shop_update_payload(db, entry_id=int(entry.id))
            source_reference = f"shop-diary:{int(entry.id)}"
            canonical_url = _shop_update_page_url(request, int(entry.id), gsn_share="social_publication", utm_source="gsn_social")
        elif payload.source_type == "demand_box":
            if payload.source_id is None:
                raise ValueError("A Public DemandBox request is required")
            demand = db.query(MarketplaceRequest).filter(MarketplaceRequest.id == int(payload.source_id), MarketplaceRequest.user_id == int(current_user.id)).first()
            if demand is None:
                raise ValueError("DemandBox request not found")
            source = _demand_share_payload(db, request_id=int(demand.id))
            source_reference = f"demand-box:{int(demand.id)}"
            canonical_url = _demand_share_page_url(request, int(demand.id))
        else:
            _require_active_public_shop(db, int(current_user.id))
            source = _preview_payload(db, gmfn_id=gmfn_id, product_id=None)
            canonical_url = _share_page_url(request, gmfn_id)
        row = create_schedule(db, user_id=int(current_user.id), frequency_minutes=payload.frequency_minutes, connection_ids=payload.connection_ids, next_run_at=payload.next_run_at, source_reference=source_reference, canonical_url=canonical_url, title=source.get("title") or "My GSN Shop", message=source.get("description") or "Open this GSN share", enabled=payload.enabled)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    destination_count = len(json.loads(row.connection_ids_json))
    return {"id": row.id, "enabled": row.enabled, "frequency_minutes": row.frequency_minutes, "next_run_at": row.next_run_at.isoformat(), "credit_cost": f"{social_publication_credit_cost(destination_count):.2f}", "credit_unit": "PC", **schedule_source_descriptor(row.source_reference)}


@router.get("/schedules")
def list_publication_schedules(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    rows = db.query(SocialPublicationSchedule).filter(SocialPublicationSchedule.user_id == int(current_user.id)).order_by(SocialPublicationSchedule.id.desc()).all()
    return {"schedules": [{"id": row.id, "enabled": row.enabled, "frequency_minutes": row.frequency_minutes, "next_run_at": row.next_run_at.isoformat(), "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None, "credit_cost": f"{social_publication_credit_cost(len(json.loads(row.connection_ids_json))):.2f}", "credit_unit": "PC", **schedule_source_descriptor(row.source_reference)} for row in rows]}


@router.patch("/schedules/{schedule_id}")
def update_publication_schedule(schedule_id: int, payload: ScheduleUpdateIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    row = db.query(SocialPublicationSchedule).filter(SocialPublicationSchedule.id == schedule_id, SocialPublicationSchedule.user_id == int(current_user.id)).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if payload.enabled and not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed daily Pipeline Credit cost before enabling automatic sharing.")
    row.enabled = payload.enabled
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    destination_count = len(json.loads(row.connection_ids_json))
    return {"id": row.id, "enabled": row.enabled, "next_run_at": row.next_run_at.isoformat(), "credit_cost": f"{social_publication_credit_cost(destination_count):.2f}", "credit_unit": "PC"}
