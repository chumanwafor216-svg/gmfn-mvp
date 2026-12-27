from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import ClanMembership, MarketplaceShop, User
from app.schemas.ai_assistance import (
    AIAssistanceResultOut,
    ProductDescriptionAssistanceIn,
    ShopAnalyticsGuidanceIn,
    SpotlightValueCoachingIn,
)
from app.services.ai_writing_assistance_service import (
    AIAssistanceError,
    request_product_description_assistance,
    request_personal_assistant_transcription,
    request_shop_analytics_guidance,
    request_spotlight_value_coaching,
    request_spotlight_transcription,
)
from app.services.community_domain_feature_policy import (
    require_domain_marketplace_shops_enabled,
    require_domain_spotlight_enabled,
)


router = APIRouter(prefix='/ai-assistance', tags=['ai-assistance'])
MAX_TRANSCRIPTION_BYTES = 10 * 1024 * 1024


def _safe_str(value: Any) -> str:
    return str(value or '').strip()


def _is_admin(user: Any) -> bool:
    return bool(getattr(user, 'is_admin', False)) or _safe_str(
        getattr(user, 'role', '')
    ).lower() == 'admin'


def _active_membership(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
) -> Optional[ClanMembership]:
    if clan_id is None:
        return None
    return (
        db.query(ClanMembership)
        .filter(ClanMembership.user_id == int(user_id))
        .filter(ClanMembership.clan_id == int(clan_id))
        .filter(ClanMembership.left_at.is_(None))
        .first()
    )


def _require_owner_shop(
    db: Session,
    *,
    shop_id: int,
    current_user: User,
) -> MarketplaceShop:
    shop = db.query(MarketplaceShop).filter(MarketplaceShop.id == int(shop_id)).first()
    if not shop or not bool(getattr(shop, 'is_active', True)):
        raise HTTPException(status_code=404, detail='Shop not found')
    if int(shop.owner_user_id) != int(current_user.id) and not _is_admin(current_user):
        raise HTTPException(status_code=403, detail='Only the shop owner can use this assistance')
    return shop


def _require_member_feature(
    db: Session,
    *,
    shop: MarketplaceShop,
    current_user: User,
    feature: str,
) -> Optional[int]:
    clan_id = int(shop.clan_id or 0) or None
    if clan_id is None or _is_admin(current_user):
        return clan_id
    membership = _active_membership(
        db,
        user_id=int(current_user.id),
        clan_id=clan_id,
    )
    if not membership:
        raise HTTPException(
            status_code=403,
            detail='Use a community where this shop owner is an active member',
        )
    if feature == 'spotlight':
        require_domain_spotlight_enabled(db, clan_id=clan_id)
    else:
        require_domain_marketplace_shops_enabled(db, clan_id=clan_id)
    return clan_id


def _raise_assistance_error(exc: AIAssistanceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={'code': exc.code, 'message': exc.message},
    ) from exc


@router.post('/shop-analytics-guidance', response_model=AIAssistanceResultOut)
def create_shop_analytics_guidance(
    payload: ShopAnalyticsGuidanceIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = _require_owner_shop(
        db,
        shop_id=int(payload.shop_id),
        current_user=current_user,
    )
    clan_id = _require_member_feature(
        db,
        shop=shop,
        current_user=current_user,
        feature='marketplace_shops',
    )
    try:
        return request_shop_analytics_guidance(
            db,
            user_id=int(current_user.id),
            clan_id=clan_id,
            shop_id=int(shop.id),
            client_request_id=payload.client_request_id,
            context_text=payload.context_text,
        )
    except AIAssistanceError as exc:
        _raise_assistance_error(exc)


@router.post('/product-description', response_model=AIAssistanceResultOut)
def create_product_description_assistance(
    payload: ProductDescriptionAssistanceIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = _require_owner_shop(
        db,
        shop_id=int(payload.shop_id),
        current_user=current_user,
    )
    clan_id = _require_member_feature(
        db,
        shop=shop,
        current_user=current_user,
        feature='marketplace_shops',
    )
    try:
        return request_product_description_assistance(
            db,
            user_id=int(current_user.id),
            clan_id=clan_id,
            shop_id=int(shop.id),
            client_request_id=payload.client_request_id,
            original_text=payload.original_text,
        )
    except AIAssistanceError as exc:
        _raise_assistance_error(exc)


@router.post('/spotlight-transcriptions', response_model=AIAssistanceResultOut)
async def create_spotlight_transcription(
    shop_id: int = Form(...),
    client_request_id: str = Form(...),
    duration_seconds: float = Form(...),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = _require_owner_shop(
        db,
        shop_id=int(shop_id),
        current_user=current_user,
    )
    clan_id = _require_member_feature(
        db,
        shop=shop,
        current_user=current_user,
        feature='spotlight',
    )
    audio_bytes = await audio.read(MAX_TRANSCRIPTION_BYTES + 1)
    try:
        return request_spotlight_transcription(
            db,
            user_id=int(current_user.id),
            clan_id=clan_id,
            shop_id=int(shop.id),
            client_request_id=client_request_id,
            audio_bytes=audio_bytes,
            filename=audio.filename or 'spotlight-answer.webm',
            mime_type=audio.content_type or '',
            duration_seconds=duration_seconds,
        )
    except AIAssistanceError as exc:
        _raise_assistance_error(exc)


@router.post('/spotlight-value-coaching', response_model=AIAssistanceResultOut)
def create_spotlight_value_coaching(
    payload: SpotlightValueCoachingIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = _require_owner_shop(
        db,
        shop_id=int(payload.shop_id),
        current_user=current_user,
    )
    clan_id = _require_member_feature(
        db,
        shop=shop,
        current_user=current_user,
        feature='spotlight',
    )
    try:
        return request_spotlight_value_coaching(
            db,
            user_id=int(current_user.id),
            clan_id=clan_id,
            shop_id=int(shop.id),
            client_request_id=payload.client_request_id,
            context_text=payload.context_text,
        )
    except AIAssistanceError as exc:
        _raise_assistance_error(exc)


@router.post('/personal-assistant-transcriptions', response_model=AIAssistanceResultOut)
async def create_personal_assistant_transcription(
    client_request_id: str = Form(...),
    duration_seconds: float = Form(...),
    clan_id: Optional[int] = Form(None),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_clan_id = int(clan_id or 0) or None
    if resolved_clan_id is not None and not _is_admin(current_user):
        membership = _active_membership(
            db,
            user_id=int(current_user.id),
            clan_id=resolved_clan_id,
        )
        if membership is None:
            raise HTTPException(
                status_code=403,
                detail='Use a community where you are an active member',
            )
    audio_bytes = await audio.read(MAX_TRANSCRIPTION_BYTES + 1)
    try:
        return request_personal_assistant_transcription(
            db,
            user_id=int(current_user.id),
            clan_id=resolved_clan_id,
            client_request_id=client_request_id,
            audio_bytes=audio_bytes,
            filename=audio.filename or 'assistant-request.webm',
            mime_type=audio.content_type or '',
            duration_seconds=duration_seconds,
        )
    except AIAssistanceError as exc:
        _raise_assistance_error(exc)
