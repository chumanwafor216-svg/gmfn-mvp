from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from decimal import Decimal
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
from app.db.pipeline_credit_models import PipelineCreditAccount, PipelineCreditServiceQuote
from app.db.social_publication_models import SocialDataDeletionRequest, SocialOAuthSession, SocialPublication, SocialPublicationAttempt, SocialPublicationCommunityRoute, SocialPublicationConnection, SocialPublicationSchedule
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
    eligible_social_communities,
    issue_social_publication_quote,
    social_publication_quote_out,
    SOCIAL_PUBLICATION_SERVICE_CODE,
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
    community_ids: list[int] = Field(default_factory=list, max_length=20)
    timezone_name: str = Field(default="UTC", min_length=1, max_length=64)
    quote_key: str | None = Field(default=None, min_length=8, max_length=96)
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
    community_ids: list[int] = Field(default_factory=list, max_length=20)
    timezone_name: str = Field(default="UTC", min_length=1, max_length=64)
    commitment_days: int = Field(default=1, ge=1, le=365)
    run_until_paused: bool = False
    quote_key: str | None = Field(default=None, min_length=8, max_length=96)
    confirm_credit_cost: bool = False


class ScheduleUpdateIn(BaseModel):
    enabled: bool
    confirm_credit_cost: bool = False


class SocialPublicationQuoteIn(BaseModel):
    connection_ids: list[int] = Field(..., min_length=1, max_length=10)
    community_ids: list[int] = Field(..., min_length=1, max_length=20)
    source_type: Literal["public_shop", "shop_diary", "demand_box"] = "public_shop"
    source_reference: str = Field(default="", max_length=160)
    source_id: int | None = Field(default=None, ge=1)
    timezone_name: str = Field(default="UTC", min_length=1, max_length=64)
    commitment_days: int = Field(default=1, ge=1, le=365)
    run_until_paused: bool = False
    idempotency_key: str = Field(..., min_length=16, max_length=160)


def _quote_consent(
    db: Session,
    *,
    current_user: User,
    payload: PublishIn | ScheduleIn,
    source_type: str,
    source_reference: str,
) -> dict[str, Any]:
    communities = sorted({int(item) for item in payload.community_ids})
    if not communities:
        raise HTTPException(status_code=409, detail="Select at least one eligible community before requesting managed publishing.")
    if not payload.quote_key:
        raise HTTPException(status_code=409, detail="Request and approve the server-calculated community publishing quote first.")
    quote = (
        db.query(PipelineCreditServiceQuote)
        .filter(PipelineCreditServiceQuote.quote_key == payload.quote_key)
        .filter(PipelineCreditServiceQuote.actor_user_id == int(current_user.id))
        .filter(PipelineCreditServiceQuote.service_code == SOCIAL_PUBLICATION_SERVICE_CODE)
        .first()
    )
    if quote is None or quote.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="The managed publishing quote has expired; request a fresh quote.")
    context = json.loads(quote.context_json or "{}")
    if sorted(int(item) for item in context.get("community_ids") or []) != communities:
        raise HTTPException(status_code=409, detail="The selected communities changed; renewed consent is required.")
    if sorted(int(item) for item in context.get("connection_ids") or []) != sorted({int(item) for item in payload.connection_ids}):
        raise HTTPException(status_code=409, detail="The selected destinations changed; renewed consent is required.")
    if str(context.get("source_type") or "") != str(source_type) or str(context.get("source_reference") or "") != str(source_reference):
        raise HTTPException(status_code=409, detail="The shared source changed; renewed consent is required.")
    if str(context.get("timezone_name") or "UTC") != str(payload.timezone_name or "UTC"):
        raise HTTPException(status_code=409, detail="The schedule timezone changed; renewed consent is required.")
    if int(context.get("commitment_days") or 1) != int(getattr(payload, "commitment_days", 1) or 1):
        raise HTTPException(status_code=409, detail="The commitment changed; renewed consent is required.")
    if bool(context.get("run_until_paused")) != bool(getattr(payload, "run_until_paused", False)):
        raise HTTPException(status_code=409, detail="The recurring approval mode changed; renewed consent is required.")
    account = db.query(PipelineCreditAccount).filter(PipelineCreditAccount.id == int(quote.account_id), PipelineCreditAccount.owner_user_id == int(current_user.id)).first()
    current_market = str(getattr(account, "pricing_region", None) or "global").strip().lower() if account else ""
    if current_market and current_market != str(context.get("credit_market") or "global").strip().lower():
        raise HTTPException(status_code=409, detail="The regional Pipeline Credit account changed; renewed consent is required.")
    quote.status = "consented"
    db.add(quote)
    db.flush()
    return {
        "tariff_version": int(context.get("tariff_version") or 0),
        "tariff_unit_credit_cost": Decimal(str(context.get("tariff_unit_credit_cost") or "1.00")),
        "consent_quote_id": int(quote.id),
        "consent_snapshot_json": json.dumps(context, sort_keys=True, separators=(",", ":")),
        "consented_at": datetime.now(timezone.utc),
    }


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
            "per_community_day": "1.00",
            "manual_sharing": "free",
            "description": "Managed publishing costs one Pipeline Credit per selected community per day, regardless of destination count. Manual sharing remains free.",
        },
    }


@router.get("/communities")
def list_social_communities(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    return {"communities": eligible_social_communities(db, user_id=int(current_user.id))}


@router.post("/quotes")
def create_social_publication_quote(
    payload: SocialPublicationQuoteIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    source_reference = str(payload.source_reference or "").strip()
    if not source_reference:
        if payload.source_type == "shop_diary" and payload.source_id:
            source_reference = f"shop-diary:{int(payload.source_id)}"
        elif payload.source_type == "demand_box" and payload.source_id:
            source_reference = f"demand-box:{int(payload.source_id)}"
        else:
            source_reference = f"public-shop:{_user_gmfn_id(current_user)}"
    try:
        quote = issue_social_publication_quote(
            db,
            actor_user_id=int(current_user.id),
            connection_ids=payload.connection_ids,
            community_ids=payload.community_ids,
            source_type=payload.source_type,
            source_reference=source_reference,
            timezone_name=payload.timezone_name,
            commitment_days=payload.commitment_days,
            run_until_paused=payload.run_until_paused,
            idempotency_key=payload.idempotency_key,
        )
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True, "quote": social_publication_quote_out(quote)}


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
        source_reference = f"public-shop:{gmfn_id}"
        consent = _quote_consent(db, current_user=current_user, payload=payload, source_type="public_shop", source_reference=source_reference)
        publication = create_publication(db, user_id=int(current_user.id), source_reference=source_reference, canonical_url=canonical_url, title=source.get("title") or "My GSN Shop", message=payload.message or source.get("description") or "Open my GSN Shop", connection_ids=payload.connection_ids, idempotency_key=payload.idempotency_key, community_ids=payload.community_ids, timezone_name=payload.timezone_name, **consent)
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
        source_reference = f"shop-diary:{int(entry.id)}"
        consent = _quote_consent(db, current_user=current_user, payload=payload, source_type="shop_diary", source_reference=source_reference)
        publication = create_publication(
            db,
            user_id=int(current_user.id),
            source_type="shop_diary",
            source_reference=source_reference,
            canonical_url=canonical_url,
            title=source.get("title") or "GSN Shop Update",
            message=payload.message or source.get("description") or "Open this GSN Shop Update",
            connection_ids=payload.connection_ids,
            idempotency_key=payload.idempotency_key,
            community_ids=payload.community_ids,
            timezone_name=payload.timezone_name,
            **consent,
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
        source_reference = f"demand-box:{int(demand.id)}"
        consent = _quote_consent(db, current_user=current_user, payload=payload, source_type="demand_box", source_reference=source_reference)
        publication = create_publication(
            db,
            user_id=int(current_user.id),
            source_type="demand_box",
            source_reference=source_reference,
            canonical_url=canonical_url,
            title=source.get("title") or "Public DemandBox request",
            message=payload.message or source.get("description") or "Open this public GSN DemandBox request",
            connection_ids=payload.connection_ids,
            idempotency_key=payload.idempotency_key,
            community_ids=payload.community_ids,
            timezone_name=payload.timezone_name,
            **consent,
        )
        publication = execute_publication(db, publication)
        _raise_if_credit_blocked(publication)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return publication_detail(db, publication.id, current_user)


@router.get("/publications")
def list_publications(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    rows = db.query(SocialPublication).filter(SocialPublication.user_id == int(current_user.id)).order_by(SocialPublication.requested_at.desc(), SocialPublication.id.desc()).limit(20).all()
    return {"publications": [{
        "id": row.id,
        "source_type": row.source_type,
        "status": row.status,
        "requested_at": row.requested_at.isoformat() if row.requested_at else None,
        "community_ids": json.loads(row.community_ids_json or "[]"),
        "credit_cost": f"{(Decimal(str(row.tariff_unit_credit_cost or '0.00')) * len(json.loads(row.community_ids_json or '[]'))).quantize(Decimal('0.01')):.2f}",
    } for row in rows]}


@router.get("/publications/{publication_id}")
def publication_detail(publication_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    publication = db.query(SocialPublication).filter(SocialPublication.id == publication_id, SocialPublication.user_id == int(current_user.id)).first()
    if publication is None:
        raise HTTPException(status_code=404, detail="Publication not found")
    attempts = db.query(SocialPublicationAttempt).filter(SocialPublicationAttempt.publication_id == publication.id).all()
    community_ids = json.loads(publication.community_ids_json or "[]")
    credit_cost = (
        Decimal(str(publication.tariff_unit_credit_cost or "1.00")) * len(community_ids)
        if community_ids else social_publication_credit_cost(len(attempts)) if attempts else Decimal("0.00")
    )
    routes = db.query(SocialPublicationCommunityRoute).filter(SocialPublicationCommunityRoute.publication_id == publication.id).all()
    return {"id": publication.id, "source_type": publication.source_type, "status": publication.status, "idempotency_key": publication.idempotency_key, "canonical_url": publication.canonical_url, "community_ids": community_ids, "credit_cost": f"{credit_cost.quantize(Decimal('0.01')):.2f}", "credit_unit": "PC", "credit_basis": "community_day" if community_ids else "legacy_destination", "attempts": [{"id": row.id, "connection_id": row.connection_id, "status": row.status, "delivery_status": row.delivery_status, "attempt_count": row.attempt_count, "provider_post_id": row.provider_post_id, "provider_permalink": row.provider_permalink, "provider_request_id": row.provider_request_id, "last_error": row.last_error, "confirmed_at": row.confirmed_at.isoformat() if row.confirmed_at else None} for row in attempts], "routes": [{"attempt_id": row.attempt_id, "connection_id": row.connection_id, "community_id": row.community_domain_id, "status": row.route_status, "confirmed_at": row.confirmed_at.isoformat() if row.confirmed_at else None} for row in routes]}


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
        consent = _quote_consent(db, current_user=current_user, payload=payload, source_type=payload.source_type, source_reference=source_reference)
        row = create_schedule(db, user_id=int(current_user.id), frequency_minutes=payload.frequency_minutes, connection_ids=payload.connection_ids, next_run_at=payload.next_run_at, source_reference=source_reference, canonical_url=canonical_url, title=source.get("title") or "My GSN Shop", message=source.get("description") or "Open this GSN share", enabled=payload.enabled, community_ids=payload.community_ids, timezone_name=payload.timezone_name, commitment_days=payload.commitment_days, run_until_paused=payload.run_until_paused, **consent)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    community_count = len(json.loads(row.community_ids_json or "[]"))
    credit_cost = Decimal(str(row.tariff_unit_credit_cost or "1.00")) * community_count if community_count else social_publication_credit_cost(len(json.loads(row.connection_ids_json)))
    return {"id": row.id, "enabled": row.enabled, "frequency_minutes": row.frequency_minutes, "next_run_at": row.next_run_at.isoformat(), "community_ids": json.loads(row.community_ids_json or "[]"), "timezone_name": row.timezone_name, "commitment_days": row.commitment_days, "run_until_paused": row.run_until_paused, "commitment_end_date": row.commitment_end_date.isoformat() if row.commitment_end_date else None, "pricing_status": row.pricing_status, "credit_cost": f"{credit_cost.quantize(Decimal('0.01')):.2f}", "credit_unit": "PC", "credit_basis": "community_day" if community_count else "legacy_destination", **schedule_source_descriptor(row.source_reference)}


@router.get("/schedules")
def list_publication_schedules(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    rows = db.query(SocialPublicationSchedule).filter(SocialPublicationSchedule.user_id == int(current_user.id)).order_by(SocialPublicationSchedule.id.desc()).all()
    return {"schedules": [{"id": row.id, "enabled": row.enabled, "frequency_minutes": row.frequency_minutes, "next_run_at": row.next_run_at.isoformat(), "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None, "community_ids": json.loads(row.community_ids_json or "[]"), "timezone_name": row.timezone_name, "commitment_days": row.commitment_days, "run_until_paused": row.run_until_paused, "commitment_end_date": row.commitment_end_date.isoformat() if row.commitment_end_date else None, "pricing_status": row.pricing_status, "credit_cost": f"{((Decimal(str(row.tariff_unit_credit_cost or '1.00')) * len(json.loads(row.community_ids_json or '[]'))) if json.loads(row.community_ids_json or '[]') else social_publication_credit_cost(len(json.loads(row.connection_ids_json)))).quantize(Decimal('0.01')):.2f}", "credit_unit": "PC", "credit_basis": "community_day" if json.loads(row.community_ids_json or '[]') else "legacy_destination", **schedule_source_descriptor(row.source_reference)} for row in rows]}


@router.patch("/schedules/{schedule_id}")
def update_publication_schedule(schedule_id: int, payload: ScheduleUpdateIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    row = db.query(SocialPublicationSchedule).filter(SocialPublicationSchedule.id == schedule_id, SocialPublicationSchedule.user_id == int(current_user.id)).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Schedule not found")
    if payload.enabled and not payload.confirm_credit_cost:
        raise HTTPException(status_code=409, detail="Confirm the displayed daily Pipeline Credit cost before enabling automatic sharing.")
    if payload.enabled and (row.pricing_status != "active" or not json.loads(row.community_ids_json or "[]")):
        raise HTTPException(status_code=409, detail="This legacy schedule is paused. Choose communities and approve a new versioned quote before enabling it.")
    row.enabled = payload.enabled
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    community_count = len(json.loads(getattr(row, "community_ids_json", "[]") or "[]"))
    credit_cost = (
        (Decimal(str(getattr(row, "tariff_unit_credit_cost", None) or "0.00")) * community_count).quantize(Decimal("0.01"))
        if community_count
        else social_publication_credit_cost(len(json.loads(getattr(row, "connection_ids_json", "[]") or "[]")))
    )
    commitment_end_date = getattr(row, "commitment_end_date", None)
    return {"id": row.id, "enabled": row.enabled, "next_run_at": row.next_run_at.isoformat(), "commitment_end_date": commitment_end_date.isoformat() if commitment_end_date else None, "run_until_paused": bool(getattr(row, "run_until_paused", False)), "credit_cost": f"{credit_cost:.2f}", "credit_unit": "PC", "credit_basis": "community_day" if community_count else "legacy_destination"}
