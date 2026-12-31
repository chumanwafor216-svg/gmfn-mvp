from __future__ import annotations

import base64
import hashlib
import json
import os
import tempfile
import threading
import uuid
from datetime import datetime, timedelta, timezone
from io import BytesIO
from html import escape
from pathlib import Path
from textwrap import wrap
from typing import Any, Optional
from urllib.parse import quote, urlencode, urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, Response
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps
from sqlalchemy.orm import Session

from app.db.models import Clan, ClanInvite, ClanMembership, MarketplaceProduct, MarketplaceRequest, MarketplaceShop, ShopDiaryEntry, TrustSlip, User
from app.deps import get_db
from app.services.marketplace_media_quality_service import (
    MediaQualityError,
    render_public_shop_share_video,
)
from app.services.demand_box_access_service import is_protected_target_request
from app.services.trust_slip_decision_packs import DECISION_PACKS, DecisionPackDefinition

router = APIRouter(prefix="/share", tags=["share-preview"])

PUBLIC_FRONTEND_ORIGIN = "https://app.globalsupportnetwork.org"
SHOP_DIARY_ACTIVITY_LABELS = {
    "work_completed": "Work completed",
    "sale_order": "Sale/order",
    "product_update": "New stock/product update",
    "business_milestone": "Business milestone",
    "event_activity": "Event/activity",
    "customer_delivery": "Customer delivery",
    "other_update": "Other update",
}
PUBLIC_SHOP_DIARY_LIVE_HOURS = 24
PUBLIC_API_ORIGIN = "https://gmfn-api.onrender.com"
PUBLIC_VISIBILITY_MODES = ("community_visible", "public", "community")
PUBLIC_SHOP_PREVIEW_VERSION = "open-shop-v4"
CARD_WIDTH = 1200
CARD_HEIGHT = 630
STORY_WIDTH = 1080
STORY_HEIGHT = 1920
CURRENT_SHOPFRONT_DEFAULT_ARTWORK = "/branding/gsn-blessed-satch-marketplace-billboard-master.png"
BLESSED_SATCH_BILLBOARD_ARTWORK = "/branding/gsn-blessed-satch-marketplace-billboard-master.png"
BLESSED_SATCH_VERIFIED_SHOP_ID = 4
BLESSED_SATCH_VERIFIED_GMFN_ID = "GMFN-U-63655DE6"
CURRENT_SHOPFRONT_DEFAULT_ARTWORK_PATH = (
    Path(__file__).resolve().parents[2]
    / "assets"
    / "gsn-blessed-satch-marketplace-billboard-master.png"
)
BLESSED_SATCH_BILLBOARD_ARTWORK_PATH = (
    Path(__file__).resolve().parents[2]
    / "assets"
    / "gsn-blessed-satch-marketplace-billboard-master.png"
)
APPROVED_SHOPFRONT_VIDEO_PATH = (
    Path(__file__).resolve().parents[2]
    / "assets"
    / "gsn-shop-entrance-approved.mp4"
)
PUBLIC_SHOP_SHARE_VIDEO_CACHE_LIMIT = 96
PUBLIC_SHOP_SHARE_VIDEO_RENDER_LOCK = threading.Lock()


def _safe_str(value: Any, default: str = "") -> str:
    text = str(value if value is not None else default).strip()
    return text or default


def _trim_origin(raw: str) -> str:
    return _safe_str(raw).rstrip("/")


def _is_private_host(host: str) -> bool:
    clean = _safe_str(host).lower()
    if clean in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
        return True
    if clean.startswith("192.168.") or clean.startswith("10."):
        return True
    parts = clean.split(".")
    if len(parts) >= 2 and parts[0] == "172":
        try:
            second = int(parts[1])
        except ValueError:
            return False
        return 16 <= second <= 31
    return False


def _public_origin_from_env(keys: tuple[str, ...], fallback: str) -> str:
    for key in keys:
        raw = _trim_origin(os.getenv(key, ""))
        if not raw:
            continue
        try:
            from urllib.parse import urlparse

            parsed = urlparse(raw)
            if parsed.scheme not in {"http", "https"}:
                continue
            if _is_private_host(parsed.hostname or ""):
                continue
            return f"{parsed.scheme}://{parsed.netloc}".rstrip("/")
        except Exception:
            continue
    return fallback


def _public_frontend_origin() -> str:
    return _public_origin_from_env(
        ("FRONTEND_BASE_URL", "GMFN_FRONTEND_BASE_URL", "PUBLIC_FRONTEND_URL"),
        PUBLIC_FRONTEND_ORIGIN,
    )


def _public_api_origin(request: Request) -> str:
    configured = _public_origin_from_env(
        ("GMFN_API_BASE_URL", "PUBLIC_API_URL", "API_BASE_URL"),
        "",
    )
    if configured:
        return configured

    try:
        host = request.url.hostname or ""
        if not _is_private_host(host):
            return str(request.base_url).rstrip("/")
    except Exception:
        pass

    return PUBLIC_API_ORIGIN


def _identity_candidates(identity_key: str) -> list[str]:
    raw = _safe_str(identity_key).upper()
    if not raw:
        return []

    candidates = [raw]
    if raw.startswith("GSN-U-"):
        candidates.append(f"GMFN-U-{raw[6:]}")
    elif raw.startswith("GMFN-U-"):
        candidates.append(f"GSN-U-{raw[7:]}")

    deduped: list[str] = []
    for item in candidates:
        if item and item not in deduped:
            deduped.append(item)
    return deduped


def _get_share_owner(db: Session, gmfn_id: str) -> Optional[User]:
    candidates = _identity_candidates(gmfn_id)
    if not candidates:
        return None
    return (
        db.query(User)
        .filter(User.gmfn_id.in_(candidates))
        .order_by(User.id.asc())
        .first()
    )


def _get_share_shop(db: Session, owner: User) -> Optional[MarketplaceShop]:
    return (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == int(owner.id))
        .filter(MarketplaceShop.is_active.is_(True))
        .order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc())
        .first()
    )


def _public_shop_share_video_cache_dir() -> Path:
    configured = _safe_str(os.getenv("GMFN_PUBLIC_SHOP_VIDEO_CACHE_DIR", ""))
    root = (
        Path(configured).expanduser()
        if configured
        else Path(tempfile.gettempdir()) / "gmfn-public-shop-share"
    )
    root.mkdir(parents=True, exist_ok=True)
    return root


def _prune_public_shop_share_video_cache(cache_dir: Path) -> None:
    try:
        cached = sorted(
            (
                path
                for path in cache_dir.glob("*.mp4")
                if path.is_file()
            ),
            key=lambda path: path.stat().st_mtime,
            reverse=True,
        )
    except OSError:
        return

    for stale_path in cached[PUBLIC_SHOP_SHARE_VIDEO_CACHE_LIMIT:]:
        try:
            stale_path.unlink()
        except OSError:
            pass


def _public_shop_share_video_path(*, owner: User, shop: MarketplaceShop) -> Path:
    source_stat = APPROVED_SHOPFRONT_VIDEO_PATH.stat()
    owner_id = _safe_str(getattr(owner, "gmfn_id", None)).upper()
    shop_name = _safe_str(getattr(shop, "name", None), "GSN public shop")
    cache_key = "|".join(
        (
            owner_id,
            shop_name,
            str(source_stat.st_size),
            str(source_stat.st_mtime_ns),
            "v1",
        )
    )
    digest = hashlib.sha256(cache_key.encode("utf-8")).hexdigest()[:24]
    return _public_shop_share_video_cache_dir() / f"shop-{digest}.mp4"


def _get_share_product(
    db: Session,
    *,
    owner: User,
    product_id: Optional[int],
) -> Optional[MarketplaceProduct]:
    if not product_id:
        return None
    return (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .filter(MarketplaceProduct.seller_user_id == int(owner.id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceProduct.visibility_mode.in_(PUBLIC_VISIBILITY_MODES))
        .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
        .first()
    )


def _shop_frontend_url(
    gmfn_id: str,
    *,
    product_id: Optional[int] = None,
    block: Optional[int] = None,
    diary_entry_id: Optional[int] = None,
    gsn_share: str = "",
    gsn_channel: str = "",
    utm_source: str = "",
) -> str:
    base = _public_frontend_origin()
    path = f"/shop/{quote(_safe_str(gmfn_id), safe='')}"
    query = {
        "product_id": str(product_id) if product_id else "",
        "diary_entry_id": str(diary_entry_id) if diary_entry_id else "",
        "gsn_share": _safe_str(gsn_share)[:80],
        "gsn_channel": _safe_str(gsn_channel)[:80],
        "utm_source": _safe_str(utm_source)[:80],
    }
    encoded_query = urlencode({key: value for key, value in query.items() if value})
    if encoded_query:
        path += f"?{encoded_query}"
    if block:
        path += f"#shop-block-{int(block)}"
    elif product_id:
        path += f"#product-{quote(str(product_id), safe='')}"
    elif diary_entry_id:
        path += "#shop-diaries"
    return f"{base}{path}"


def _vault_request_frontend_url(gmfn_id: str) -> str:
    base = _public_frontend_origin()
    path = f"/shop/{quote(_safe_str(gmfn_id), safe='')}#private-vault"
    return f"{base}{path}"


def _share_card_url(
    request: Request,
    gmfn_id: str,
    *,
    product_id: Optional[int] = None,
    block: Optional[int] = None,
) -> str:
    base = _public_api_origin(request)
    path = f"/share/shop/{quote(_safe_str(gmfn_id), safe='')}/card.png"
    query: list[str] = [
        f"preview={quote(PUBLIC_SHOP_PREVIEW_VERSION, safe='')}"
    ]
    if product_id:
        query.append(f"product_id={quote(str(product_id), safe='')}")
    if block:
        query.append(f"block={quote(str(block), safe='')}")
    return f"{base}{path}{'?' + '&'.join(query) if query else ''}"


def _vault_request_card_url(request: Request, gmfn_id: str) -> str:
    base = _public_api_origin(request)
    path = f"/share/vault-request/{quote(_safe_str(gmfn_id), safe='')}/card.png"
    return f"{base}{path}"


def _identity_frontend_url(gmfn_id: str) -> str:
    base = _public_frontend_origin()
    path = f"/id/{quote(_safe_str(gmfn_id), safe='')}"
    return f"{base}{path}"


def _identity_share_page_url(request: Request, gmfn_id: str) -> str:
    base = _public_api_origin(request)
    path = f"/share/id/{quote(_safe_str(gmfn_id), safe='')}"
    return f"{base}{path}"


def _identity_share_card_url(request: Request, gmfn_id: str) -> str:
    return f"{_identity_share_page_url(request, gmfn_id)}/card.png"


def _join_frontend_url(
    code: str,
) -> str:
    base = _public_frontend_origin()
    safe_code = quote(_safe_str(code), safe="")
    return f"{base}/start/join/{safe_code}"


def _join_share_page_url(
    request: Request,
    code: str,
    *,
    community_code: str = "",
    qr_policy: str = "",
) -> str:
    base = _public_api_origin(request)
    safe_code = quote(_safe_str(code), safe="")
    params = {
        "community_code": _safe_str(community_code),
        "qr_policy": _safe_str(qr_policy),
    }
    query = urlencode({key: value for key, value in params.items() if _safe_str(value)})
    return f"{base}/share/join/{safe_code}{'?' + query if query else ''}"


def _join_share_card_url(
    request: Request,
    code: str,
    *,
    community_code: str = "",
    qr_policy: str = "",
) -> str:
    base = _public_api_origin(request)
    safe_code = quote(_safe_str(code), safe="")
    params = {
        "community_code": _safe_str(community_code),
        "qr_policy": _safe_str(qr_policy),
    }
    query = urlencode({key: value for key, value in params.items() if _safe_str(value)})
    return f"{base}/share/join/{safe_code}/card.png{'?' + query if query else ''}"



TRUSTSLIP_SHARE_QUERY_FIELDS = {
    "p": "decision_pack",
    "ap": "access_purpose",
    "q": "recipient_question",
    "f": "decision_focus",
    "s": "access_scope",
    "vs": "verification_scope",
    "vsl": "verification_scope_label",
    "vsb": "verification_scope_boundary",
    "cid": "verification_community_id",
    "cl": "verification_community_label",
    "cr": "verification_community_ref",
}
TRUSTSLIP_SHARE_ERROR = "trustslip_share_reference_not_found"
TRUSTSLIP_SHARE_SCOPES = {"community_specific", "all_visible", "public_decision_pack"}


def _trustslip_share_not_found() -> None:
    raise HTTPException(status_code=404, detail=TRUSTSLIP_SHARE_ERROR)


def _decode_trustslip_share_ref(share_ref: str) -> dict[str, str]:
    clean_ref = _safe_str(share_ref)
    if not clean_ref or len(clean_ref) > 3000:
        _trustslip_share_not_found()
    if any(char not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" for char in clean_ref):
        _trustslip_share_not_found()

    try:
        padded = clean_ref + "=" * (-len(clean_ref) % 4)
        raw = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        payload = json.loads(raw)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=TRUSTSLIP_SHARE_ERROR) from exc

    if not isinstance(payload, dict) or _safe_str(payload.get("v")) not in {"1", "1.0"}:
        _trustslip_share_not_found()

    code = _safe_str(payload.get("c"))
    if not code or any(char in code for char in "/?#\\"):
        _trustslip_share_not_found()

    context: dict[str, str] = {"c": code}
    for key in ("p", "ap", "q", "f", "s", "vs", "vsl", "vsb", "cid", "cl", "cr"):
        value = _safe_str(payload.get(key))
        if value:
            context[key] = value[:500]
    return context


def _trustslip_decision_pack_from_context(context: dict[str, str]) -> DecisionPackDefinition:
    pack_key = _safe_str(context.get("p"))
    for pack in DECISION_PACKS:
        if pack.key == pack_key:
            return pack
    _trustslip_share_not_found()


def _trustslip_clan_display_name(clan: Clan) -> str:
    return (
        _safe_str(getattr(clan, "marketplace_name", ""))
        or _safe_str(getattr(clan, "name", ""))
        or _safe_str(getattr(clan, "community_code", ""))
        or f"Community {clan.id}"
    )


def _trustslip_lookup_by_code(db: Session, code: str) -> TrustSlip:
    slip = db.query(TrustSlip).filter(TrustSlip.code == code).order_by(TrustSlip.id.desc()).first()
    if not slip:
        _trustslip_share_not_found()
    return slip


def _trustslip_lookup_clan(db: Session, *, clan_id: str = "", community_ref: str = "") -> Optional[Clan]:
    by_id = None
    clean_id = _safe_str(clan_id)
    if clean_id:
        try:
            numeric_id = int(clean_id)
        except ValueError:
            _trustslip_share_not_found()
        if numeric_id <= 0:
            _trustslip_share_not_found()
        by_id = db.query(Clan).filter(Clan.id == numeric_id).first()
        if not by_id:
            _trustslip_share_not_found()

    by_ref = None
    clean_ref = _safe_str(community_ref)
    if clean_ref:
        by_ref = db.query(Clan).filter(Clan.community_code == clean_ref).first()
        if not by_ref:
            _trustslip_share_not_found()

    if by_id and by_ref and by_id.id != by_ref.id:
        _trustslip_share_not_found()
    return by_id or by_ref


def _trustslip_resolve_preview_clan(db: Session, *, slip: TrustSlip, context: dict[str, str]) -> Clan:
    requested_clan = _trustslip_lookup_clan(
        db,
        clan_id=_safe_str(context.get("cid")),
        community_ref=_safe_str(context.get("cr")),
    )
    clan = requested_clan or db.query(Clan).filter(Clan.id == slip.clan_id).first()
    if not clan:
        _trustslip_share_not_found()

    if clan.id == slip.clan_id:
        return clan

    membership = (
        db.query(ClanMembership.id)
        .filter(
            ClanMembership.clan_id == clan.id,
            ClanMembership.user_id == slip.holder_user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership:
        _trustslip_share_not_found()
    return clan


def _trustslip_scope(value: str, *, default: str = "community_specific") -> str:
    scope = _safe_str(value)
    return scope if scope in TRUSTSLIP_SHARE_SCOPES else default


def _trustslip_scope_boundary(scope: str, community_label: str) -> str:
    if scope == "all_visible":
        return "The recipient view decides which public evidence is available for this TrustSlip."
    if scope == "public_decision_pack":
        return "The recipient view applies the public Decision Pack boundaries for this TrustSlip."
    return f"Live confirmation requests should be answered by {community_label}."


def _validated_trustslip_share_context(db: Session, share_ref: str) -> dict[str, Any]:
    decoded = _decode_trustslip_share_ref(share_ref)
    slip = _trustslip_lookup_by_code(db, decoded["c"])
    pack = _trustslip_decision_pack_from_context(decoded)
    clan = _trustslip_resolve_preview_clan(db, slip=slip, context=decoded)
    community_label = _trustslip_clan_display_name(clan)
    scope = _trustslip_scope(_safe_str(decoded.get("s")))
    verification_scope = _trustslip_scope(_safe_str(decoded.get("vs")), default=scope)

    context = dict(decoded)
    context.update(
        {
            "c": slip.code,
            "p": pack.key,
            "ap": pack.label,
            "q": pack.recipient_question,
            "f": pack.focus,
            "s": scope,
            "vs": verification_scope,
            "vsl": community_label,
            "vsb": _trustslip_scope_boundary(verification_scope, community_label),
            "cid": str(clan.id),
            "cl": community_label,
            "cr": _safe_str(clan.community_code),
        }
    )
    return {
        "context": context,
        "pack": pack,
        "clan": clan,
        "community_label": community_label,
        "slip": slip,
    }


def _trustslip_frontend_url(context: dict[str, str]) -> str:
    base = _public_frontend_origin()
    code = quote(context["c"], safe="")
    query = urlencode(
        {
            param_name: context.get(short_key, "")
            for short_key, param_name in TRUSTSLIP_SHARE_QUERY_FIELDS.items()
            if _safe_str(context.get(short_key, ""))
        }
    )
    return f"{base}/t/{code}{'?' + query if query else ''}"


def _trustslip_share_page_url(request: Request, share_ref: str) -> str:
    base = _public_api_origin(request)
    return f"{base}/share/trustslip/{quote(_safe_str(share_ref), safe='')}"


def _trustslip_share_card_url(request: Request, share_ref: str) -> str:
    base = _public_api_origin(request)
    return f"{base}/share/trustslip/{quote(_safe_str(share_ref), safe='')}/card.png"


def _trustslip_preview_payload(db: Session, share_ref: str) -> dict[str, Any]:
    resolved = _validated_trustslip_share_context(db, share_ref)
    context = resolved["context"]
    pack = resolved["pack"]
    purpose = pack.label
    community = resolved["community_label"]
    description_context = " - ".join(item for item in (purpose, community) if _safe_str(item))
    description = f"{description_context}. Open to review the shared evidence and its current status." if description_context else "Open to review the shared evidence and its current status."
    return {
        "title": "GSN TrustSlip",
        "description": description,
        "purpose": purpose,
        "community": community,
        "code": context["c"],
        "target_url": _trustslip_frontend_url(context),
        "context": context,
    }


def _get_join_invite_context(
    db: Session,
    *,
    code: str,
    community_code: str = "",
) -> tuple[Optional[Clan], Optional[ClanInvite]]:
    clean_code = _safe_str(code)
    if clean_code:
        invite_row = (
            db.query(ClanInvite)
            .filter(ClanInvite.code == clean_code)
            .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
            .first()
        )
        if invite_row is not None and _join_invite_is_available(invite_row):
            clan = db.get(Clan, int(invite_row.clan_id))
            if clan is not None and _safe_str(getattr(clan, "status", "active")).lower() == "active":
                supplied_community_code = _safe_str(community_code)
                saved_community_code = _safe_str(getattr(clan, "community_code", None))
                if supplied_community_code and supplied_community_code != saved_community_code:
                    return None, None
                return clan, invite_row
        if invite_row is not None:
            return None, None

        legacy_clan = (
            db.query(Clan)
            .filter(Clan.invite_code == clean_code)
            .order_by(Clan.id.desc())
            .first()
        )
        if legacy_clan is not None and _legacy_join_invite_is_available(legacy_clan):
            supplied_community_code = _safe_str(community_code)
            saved_community_code = _safe_str(getattr(legacy_clan, "community_code", None))
            if supplied_community_code and supplied_community_code != saved_community_code:
                return None, None
            return legacy_clan, None

    return None, None


def _utc_datetime(value: Any) -> Optional[datetime]:
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _join_invite_is_available(invite: ClanInvite) -> bool:
    if not bool(getattr(invite, "is_active", False)):
        return False
    if getattr(invite, "revoked_at", None) is not None:
        return False
    expires_at = _utc_datetime(getattr(invite, "expires_at", None))
    if expires_at is not None and expires_at < datetime.now(timezone.utc):
        return False
    max_uses = int(getattr(invite, "max_uses", 0) or 0)
    uses = int(getattr(invite, "uses", 0) or 0)
    return max_uses <= 0 or uses < max_uses


def _legacy_join_invite_is_available(clan: Clan) -> bool:
    if _safe_str(getattr(clan, "status", "active")).lower() != "active":
        return False
    expires_at = _utc_datetime(getattr(clan, "invite_expires_at", None))
    if expires_at is not None and expires_at < datetime.now(timezone.utc):
        return False
    max_uses = int(getattr(clan, "invite_max_uses", 0) or 0)
    uses = int(getattr(clan, "invite_uses", 0) or 0)
    return max_uses <= 0 or uses < max_uses


def _public_join_inviter_name(user: Optional[User]) -> str:
    if user is None:
        return ""
    for raw_value in (
        getattr(user, "display_name", None),
        getattr(user, "name", None),
        getattr(user, "full_name", None),
    ):
        value = _safe_str(raw_value)
        digits = "".join(character for character in value if character.isdigit())
        if value and "@" not in value and len(digits) < 7:
            return value
    return "A GSN member"


def _join_invite_preview_payload(
    db: Session,
    *,
    code: str,
    community_code: str = "",
) -> dict[str, str]:
    clan, invite_row = _get_join_invite_context(
        db,
        code=code,
        community_code=community_code,
    )
    inviter = None
    shop = None
    product = None
    if clan is not None:
        inviter_user_id = int(
            getattr(invite_row, "created_by_user_id", 0)
            or getattr(clan, "created_by_user_id", 0)
            or 0
        )
        inviter = db.get(User, inviter_user_id) if inviter_user_id else None
    if clan is not None and invite_row is not None:
        shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.clan_id == int(clan.id))
            .filter(MarketplaceShop.owner_user_id == int(invite_row.created_by_user_id))
            .filter(MarketplaceShop.is_active.is_(True))
            .order_by(MarketplaceShop.created_at.desc(), MarketplaceShop.id.desc())
            .first()
        )
        if shop is not None:
            product = (
                db.query(MarketplaceProduct)
                .filter(MarketplaceProduct.shop_id == int(shop.id))
                .filter(MarketplaceProduct.clan_id == int(clan.id))
                .filter(MarketplaceProduct.seller_user_id == int(invite_row.created_by_user_id))
                .filter(MarketplaceProduct.is_active.is_(True))
                .filter(MarketplaceProduct.visibility_mode.in_(PUBLIC_VISIBILITY_MODES))
                .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
                .first()
            )

    if clan is None:
        return {
            "gmfn_id": "",
            "owner_name": "GSN",
            "shop_name": "Community invitation",
            "product_line": "Check whether this invitation is still available",
            "trust_line": "Invitation unavailable or expired",
            "title": "GSN community invitation",
            "description": "Open GSN to check whether this invitation is still available.",
            "price": "",
            "target_url": _join_frontend_url(code),
            "community_name": "",
            "marketplace_name": "",
            "invite_code": _safe_str(code),
            "hero_image_url": "",
            "shopfront_card": "",
            "card_label": "Invitation",
            "cta_label": "CHECK INVITATION",
        }

    resolved_community_code = _safe_str(getattr(clan, "community_code", None))
    community_name = _safe_str(getattr(clan, "name", None), "GSN community")
    marketplace_name = _safe_str(getattr(clan, "marketplace_name", None)) or community_name
    inviter_name = _public_join_inviter_name(inviter)
    saved_admission_mode = _safe_str(
        getattr(invite_row, "admission_mode", None)
        if invite_row is not None
        else getattr(clan, "admission_mode", None)
    ).lower()
    admission_mode = (
        saved_admission_mode
        if saved_admission_mode in {"instant_invite", "admin_approval", "community_vote"}
        else "community_vote"
    )
    shop_name = marketplace_name
    product_line = "Come and join me on GSN" if inviter_name else "Join this GSN community"
    title = (
        f"{inviter_name} invited you to join {marketplace_name} on GSN"
        if inviter_name
        else f"Invitation to join {marketplace_name} on GSN"
    )
    if admission_mode == "instant_invite":
        description = "Open to join this GSN community. No approval wait."
        trust_line = "Invitation - no approval wait"
        card_label = "Invitation"
    elif admission_mode == "admin_approval":
        description = "Open to request access. A community administrator must approve it."
        trust_line = "Request access - administrator approval"
        card_label = "Join request"
    else:
        description = "Open to request access. Community approval is required."
        trust_line = "Request access - community approval"
        card_label = "Join request"
    target_url = _join_frontend_url(code)
    hero_image_url = (
        _safe_str(getattr(shop, "image_url", None))
        or _safe_str(getattr(product, "image_url", None))
    )

    return {
        "gmfn_id": resolved_community_code,
        "owner_name": inviter_name or "A known GSN member",
        "shop_name": shop_name,
        "product_line": product_line,
        "trust_line": trust_line,
        "title": title,
        "description": description,
        "price": _money_text(product),
        "target_url": target_url,
        "community_name": community_name,
        "marketplace_name": marketplace_name,
        "invite_code": _safe_str(code),
        "hero_image_url": hero_image_url,
        "shopfront_card": "1",
        "card_label": card_label,
        "cta_label": "OPEN INVITATION",
    }


def _share_page_url(
    request: Request,
    gmfn_id: str,
    *,
    product_id: Optional[int] = None,
    block: Optional[int] = None,
) -> str:
    base = _public_api_origin(request)
    path = f"/share/shop/{quote(_safe_str(gmfn_id), safe='')}/open"
    query: list[str] = []
    if product_id:
        query.append(f"product_id={quote(str(product_id), safe='')}")
    if block:
        query.append(f"block={quote(str(block), safe='')}")
    return f"{base}{path}{'?' + '&'.join(query) if query else ''}"


def _vault_request_page_url(request: Request, gmfn_id: str) -> str:
    base = _public_api_origin(request)
    path = f"/share/vault-request/{quote(_safe_str(gmfn_id), safe='')}"
    return f"{base}{path}"


def _money_text(product: Optional[MarketplaceProduct]) -> str:
    if product is None:
        return ""
    amount = _safe_str(getattr(product, "price", ""))
    currency = _safe_str(getattr(product, "currency", "NGN"), "NGN")
    if not amount:
        return "Price on request"

    unit = currency.upper()
    if unit in {"GBP", "GDP", "POUND", "POUNDS"}:
        return f"GBP {amount}"
    if unit in {"USD", "$"}:
        return f"USD {amount}"
    if unit in {"EUR"}:
        return f"EUR {amount}"
    if unit in {"NGN"}:
        return f"NGN {amount}"
    return f"{amount} {unit}".strip()


def _preview_payload(
    db: Session,
    *,
    gmfn_id: str,
    product_id: Optional[int],
) -> dict[str, str]:
    owner = _get_share_owner(db, gmfn_id)
    shop = _get_share_shop(db, owner) if owner else None
    product = _get_share_product(db, owner=owner, product_id=product_id) if owner else None

    owner_id = _safe_str(getattr(owner, "gmfn_id", None), _safe_str(gmfn_id).upper())
    shop_name = _safe_str(getattr(shop, "name", None), "GSN public shop")
    owner_name = _safe_str(getattr(owner, "display_name", None), "GSN member")
    clan = (
        db.query(Clan)
        .filter(Clan.id == int(getattr(shop, "clan_id", 0) or 0))
        .first()
        if shop is not None and getattr(shop, "clan_id", None) is not None
        else None
    )
    community_name = (
        _safe_str(getattr(clan, "marketplace_name", None))
        or _safe_str(getattr(clan, "name", None))
    )
    shop_description = _safe_str(
        getattr(shop, "description", None),
        "Open this public shop on GSN.",
    )
    product_title = _safe_str(getattr(product, "name", None))
    product_description = _safe_str(getattr(product, "description", None))
    product_line = product_title or product_description or "My GSN Shop"

    visual_product = product if _safe_str(getattr(product, "image_url", None)) else None
    if visual_product is None and shop is not None:
        visual_product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.shop_id == int(shop.id))
            .filter(MarketplaceProduct.seller_user_id == int(owner.id))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(MarketplaceProduct.visibility_mode.in_(PUBLIC_VISIBILITY_MODES))
            .filter(MarketplaceProduct.image_url.isnot(None))
            .filter(MarketplaceProduct.image_url != "")
            .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
            .first()
        )
    hero_image_url = (
        _safe_str(getattr(visual_product, "image_url", None))
        or _safe_str(getattr(shop, "image_url", None))
    )
    shopfront_artwork_url = _safe_str(getattr(shop, "image_url", None))
    is_verified_blessed_satch = bool(
        shop is not None
        and int(getattr(shop, "id", 0) or 0) == BLESSED_SATCH_VERIFIED_SHOP_ID
        and owner_id.upper() == BLESSED_SATCH_VERIFIED_GMFN_ID
    )
    if not shopfront_artwork_url and is_verified_blessed_satch:
        shopfront_artwork_url = BLESSED_SATCH_BILLBOARD_ARTWORK

    title = (
        f"My GSN Shop – {shop_name} | {product_line}"
        if product is not None
        else f"My GSN Shop – {shop_name}"
    )
    description = (
        f"Open My GSN Shop – {shop_name} to view this item and current shop details."
        if product is not None
        else f"Open My GSN Shop – {shop_name} on GSN to see current products and services."
    )

    return {
        "gmfn_id": owner_id,
        "owner_name": owner_name,
        "shop_name": shop_name,
        "business_name": shop_name,
        "community_name": community_name,
        "product_line": product_line,
        "trust_line": "My GSN Shop – current items and contact details",
        "title": title,
        "description": description,
        "price": _money_text(product),
        "hero_image_url": hero_image_url,
        "shopfront_artwork_url": shopfront_artwork_url,
        "verified_blessed_satch": "1" if is_verified_blessed_satch else "0",
    }


def _identity_preview_payload(db: Session, *, gmfn_id: str) -> dict[str, str]:
    owner = _get_share_owner(db, gmfn_id)
    if owner is None:
        raise HTTPException(status_code=404, detail="GSN ID not found.")

    owner_id = _safe_str(getattr(owner, "gmfn_id", None)).upper()
    if not owner_id:
        raise HTTPException(status_code=404, detail="GSN ID not found.")

    display_name = _public_join_inviter_name(owner) or "GSN member"
    return {
        "gmfn_id": owner_id,
        "display_name": display_name,
        "profile_image_url": _safe_str(getattr(owner, "profile_image_url", None)),
        "title": "Open my GSN card",
        "description": f"{display_name} shared a GSN identity card with you.",
        "target_url": _identity_frontend_url(owner_id),
    }



def _shop_update_payload(db: Session, *, entry_id: int) -> dict[str, Any]:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=PUBLIC_SHOP_DIARY_LIVE_HOURS)
    entry = (
        db.query(ShopDiaryEntry)
        .filter(ShopDiaryEntry.id == int(entry_id))
        .filter(ShopDiaryEntry.is_public.is_(True))
        .filter(ShopDiaryEntry.is_active.is_(True))
        .filter(ShopDiaryEntry.evidence_class != "gsn_insight")
        .filter(ShopDiaryEntry.occurred_at >= cutoff)
        .first()
    )
    if entry is None:
        raise HTTPException(status_code=404, detail="Live shop update not found")

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(entry.shop_id))
        .filter(MarketplaceShop.owner_user_id == int(entry.owner_user_id))
        .filter(MarketplaceShop.is_active.is_(True))
        .first()
    )
    owner = db.query(User).filter(User.id == int(entry.owner_user_id)).first()
    if shop is None or owner is None:
        raise HTTPException(status_code=404, detail="Live shop update not found")

    shop_name = _safe_str(getattr(shop, "name", None), "GSN public shop")
    owner_id = _safe_str(getattr(owner, "gmfn_id", None))
    if not owner_id:
        raise HTTPException(status_code=404, detail="Live shop update not found")

    activity_label = SHOP_DIARY_ACTIVITY_LABELS.get(
        _safe_str(getattr(entry, "activity_type", None)).lower(),
        "Other update",
    )
    note = _safe_str(getattr(entry, "note", None), "Live shop update")[:220]
    return {
        "entry_id": int(entry.id),
        "gmfn_id": owner_id,
        "owner_name": _safe_str(getattr(owner, "display_name", None), "GSN member"),
        "shop_name": shop_name,
        "product_line": note,
        "trust_line": f"{activity_label} - Live for 24 hours",
        "title": f"{activity_label} | {shop_name}",
        "description": "GSN Shop Update. Tap to open this live public update.",
        "price": "",
    }


def _shop_update_page_url(
    request: Request,
    entry_id: int,
    *,
    gsn_share: str = "",
    gsn_channel: str = "",
    utm_source: str = "",
) -> str:
    base = _public_api_origin(request)
    path = f"/share/shop-update/{int(entry_id)}"
    query = {
        "gsn_share": _safe_str(gsn_share)[:80],
        "gsn_channel": _safe_str(gsn_channel)[:80],
        "utm_source": _safe_str(utm_source)[:80],
    }
    encoded_query = urlencode({key: value for key, value in query.items() if value})
    return f"{base}{path}{'?' + encoded_query if encoded_query else ''}"


def _shop_update_card_url(request: Request, entry_id: int) -> str:
    return f"{_public_api_origin(request)}/share/shop-update/{int(entry_id)}/card.png"


def _demand_share_payload(db: Session, *, request_id: int) -> dict[str, Any]:
    row = db.query(MarketplaceRequest).filter(
        MarketplaceRequest.id == int(request_id),
        MarketplaceRequest.status == "open",
    ).first()
    expires_at = getattr(row, "expires_at", None)
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if row is None or expires_at is not None and expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=404, detail="Public DemandBox request not found")
    if (
        str(getattr(row, "conversation_kind", "demand")) == "general_chat"
        or is_protected_target_request(row)
        or str(getattr(row, "visibility_scope", "")) != "public"
        or not bool(getattr(row, "external_publication_authorized", False))
    ):
        raise HTTPException(status_code=404, detail="Public DemandBox request not found")
    owner = db.query(User).filter(User.id == int(row.user_id)).first()
    return {
        "request_id": int(row.id),
        "title": f"Public DemandBox | {_safe_str(row.title, 'GSN demand')}",
        "description": _safe_str(row.description, "A public demand shared from GSN."),
        "owner_name": _safe_str(getattr(owner, "display_name", None), "GSN member"),
        "area": _safe_str(getattr(row, "area", None)),
    }


def _demand_share_page_url(request: Request, request_id: int) -> str:
    return f"{_public_api_origin(request)}/share/demand/{int(request_id)}"

def _vault_request_payload(db: Session, *, gmfn_id: str) -> dict[str, str]:
    payload = _preview_payload(db, gmfn_id=gmfn_id, product_id=None)
    shop_name = payload["shop_name"]
    payload.update(
        {
            "product_line": "Private Vault request",
            "trust_line": "Owner-issued private link only",
            "title": f"{shop_name} | GSN Private Vault",
            "description": "Request owner-issued access to selected private Vault offers.",
            "price": "",
        }
    )
    return payload


def _svg_text_lines(text: str, *, max_chars: int, max_lines: int) -> list[str]:
    clean = " ".join(_safe_str(text).split())
    lines = wrap(clean, width=max_chars, break_long_words=False, break_on_hyphens=False)
    if len(lines) <= max_lines:
        return lines or [""]
    return [*lines[: max_lines - 1], f"{lines[max_lines - 1].rstrip()}..."]


def _font(size: int, *, bold: bool = False) -> ImageFont.ImageFont:
    names = (
        ("arialbd.ttf", "Arial Bold.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf")
        if bold
        else ("arial.ttf", "Arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf")
    )
    roots = (
        "",
        "C:/Windows/Fonts/",
        "/usr/share/fonts/truetype/dejavu/",
        "/usr/share/fonts/truetype/liberation2/",
        "/usr/share/fonts/truetype/msttcorefonts/",
    )
    for root in roots:
        for name in names:
            try:
                return ImageFont.truetype(f"{root}{name}", size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def _text_width(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont) -> float:
    try:
        return float(draw.textlength(text, font=font))
    except Exception:
        return float(draw.textbbox((0, 0), text, font=font)[2])


def _png_text_lines(
    text: str,
    *,
    draw: ImageDraw.ImageDraw,
    font: ImageFont.ImageFont,
    max_width: int,
    max_lines: int,
) -> list[str]:
    clean = " ".join(_safe_str(text).split())
    if not clean:
        return [""]

    lines: list[str] = []
    current = ""
    for word in clean.split(" "):
        candidate = f"{current} {word}".strip()
        if not current or _text_width(draw, candidate, font) <= max_width:
            current = candidate
            continue
        lines.append(current)
        current = word
        if len(lines) >= max_lines:
            break

    if len(lines) < max_lines and current:
        lines.append(current)

    if len(lines) > max_lines:
        lines = lines[:max_lines]

    if _text_width(draw, lines[-1], font) > max_width:
        line = lines[-1]
        while line and _text_width(draw, f"{line}...", font) > max_width:
            line = line[:-1].rstrip()
        lines[-1] = f"{line}..." if line else "..."
    elif len(clean.split(" ")) > len(" ".join(lines).split(" ")):
        line = lines[-1]
        while line and _text_width(draw, f"{line}...", font) > max_width:
            line = line[:-1].rstrip()
        lines[-1] = f"{line}..." if line else "..."

    return lines or [""]


def _draw_lines(
    draw: ImageDraw.ImageDraw,
    lines: list[str],
    *,
    x: int,
    y: int,
    font: ImageFont.ImageFont,
    fill: str,
    gap: int,
) -> int:
    current_y = y
    for line in lines:
        draw.text((x, current_y), line, font=font, fill=fill)
        bbox = draw.textbbox((x, current_y), line or "Ag", font=font)
        current_y += max(1, bbox[3] - bbox[1]) + gap
    return current_y


def _gradient_card(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGBA", size, "#061827")
    pixels = image.load()
    for y in range(height):
        ratio = y / max(1, height - 1)
        r = int(6 + ratio * 5)
        g = int(24 + ratio * 21)
        b = int(39 + ratio * 35)
        for x in range(width):
            pixels[x, y] = (r, g, b, 255)
    return image


def _local_marketplace_image_path(value: Any) -> Optional[Path]:
    path = urlsplit(_safe_str(value)).path
    prefix = "/uploads/marketplace/images/"
    if not path.startswith(prefix):
        return None

    filename = Path(path).name
    if not filename or filename != path[len(prefix):]:
        return None

    root = (
        Path(_safe_str(os.getenv("GMFN_UPLOADS_DIR", "uploads"), "uploads"))
        .expanduser()
        .resolve()
        / "marketplace"
        / "images"
    )
    candidate = (root / filename).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    return candidate if candidate.is_file() else None


def _local_branding_image_path(value: Any) -> Optional[Path]:
    path = urlsplit(_safe_str(value)).path.replace("\\", "/")
    prefix = "/branding/"
    relative = path[len(prefix) :].lstrip("/") if path.startswith(prefix) else ""
    parts = Path(relative).parts
    if not relative or len(parts) != 1 or parts[0] in {"", ".", ".."}:
        return None

    candidate = (
        Path(__file__).resolve().parents[2]
        / "assets"
        / parts[0]
    ).resolve()
    try:
        candidate.relative_to(
            (Path(__file__).resolve().parents[2] / "assets").resolve()
        )
    except ValueError:
        return None
    return candidate if candidate.is_file() else None


def _share_card_source_path(value: Any) -> Optional[Path]:
    return _local_marketplace_image_path(value) or _local_branding_image_path(value)


def _share_card_hero(value: Any, size: tuple[int, int]) -> Optional[Image.Image]:
    source_path = _share_card_source_path(value)
    if source_path is None:
        return None

    try:
        with Image.open(source_path) as source:
            prepared = ImageOps.exif_transpose(source).convert("RGB")
            return ImageOps.fit(
                prepared,
                size,
                method=Image.Resampling.LANCZOS,
                centering=(0.5, 0.42),
            ).convert("RGBA")
    except Exception:
        return None


def _identity_profile_hero(value: Any, size: tuple[int, int]) -> Optional[Image.Image]:
    path = urlsplit(_safe_str(value)).path.replace("\\", "/")
    allowed_prefix = "/uploads/profile/users/"
    if not path.startswith(allowed_prefix):
        return None

    relative = path[len("/uploads/") :].lstrip("/")
    relative_parts = Path(relative).parts
    if (
        not relative
        or any(part in {"", ".", ".."} for part in relative_parts)
        or Path(relative).name != Path(path).name
    ):
        return None

    try:
        root = Path(_safe_str(os.getenv("GMFN_UPLOADS_DIR", "uploads"), "uploads")).expanduser().resolve()
        candidate = (root / relative).resolve()
        candidate.relative_to(root)
    except Exception:
        return None

    if not candidate.is_file():
        return None

    try:
        with Image.open(candidate) as source:
            prepared = ImageOps.exif_transpose(source).convert("RGB")
            return ImageOps.fit(
                prepared,
                size,
                method=Image.Resampling.LANCZOS,
                centering=(0.5, 0.34),
            ).convert("RGBA")
    except Exception:
        return None


def _approved_shopfront_share_hero(
    size: tuple[int, int],
    payload: Optional[dict[str, str]] = None,
) -> Optional[Image.Image]:
    source_path = _share_card_source_path((payload or {}).get("shopfront_artwork_url"))
    if source_path is None and (payload or {}).get("verified_blessed_satch") == "1":
        source_path = BLESSED_SATCH_BILLBOARD_ARTWORK_PATH
    if source_path is None:
        source_path = CURRENT_SHOPFRONT_DEFAULT_ARTWORK_PATH
    if not source_path.is_file():
        return None
    try:
        with Image.open(source_path) as source:
            prepared = ImageOps.exif_transpose(source).convert("RGB")
            if (payload or {}).get("verified_blessed_satch") == "1":
                fitted = ImageOps.contain(prepared, size, method=Image.Resampling.LANCZOS)
                contained = Image.new("RGB", size, "#061827")
                contained.paste(
                    fitted,
                    ((size[0] - fitted.width) // 2, (size[1] - fitted.height) // 2),
                )
                fitted = contained
            else:
                fitted = ImageOps.fit(
                    prepared,
                    size,
                    method=Image.Resampling.LANCZOS,
                    centering=(0.5, 0.5),
                )
            return ImageEnhance.Sharpness(fitted).enhance(1.18).convert("RGBA")
    except Exception:
        return None


def _fitted_png_text_lines(
    text: str,
    *,
    draw: ImageDraw.ImageDraw,
    max_width: int,
    max_lines: int,
    initial_size: int,
    minimum_size: int,
    bold: bool = True,
) -> tuple[ImageFont.ImageFont, list[str]]:
    for size in range(initial_size, minimum_size - 1, -2):
        font = _font(size, bold=bold)
        lines = _png_text_lines(
            text,
            draw=draw,
            font=font,
            max_width=max_width,
            max_lines=max_lines,
        )
        if not any(line.endswith("...") for line in lines):
            return font, lines
    font = _font(minimum_size, bold=bold)
    return font, _png_text_lines(
        text,
        draw=draw,
        font=font,
        max_width=max_width,
        max_lines=max_lines,
    )


def _draw_people_market_fallback(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGBA", size, "#0B2D4A")
    draw = ImageDraw.Draw(image)
    draw.ellipse((-120, -80, width + 80, height + 180), fill="#0A6FAE")
    draw.ellipse((width // 4, -110, width + 160, height // 2 + 90), fill="#D6AA45")
    draw.rectangle((0, int(height * 0.68), width, height), fill="#113C50")

    stall_y = int(height * 0.18)
    draw.polygon(
        [
            (int(width * 0.08), stall_y),
            (int(width * 0.92), stall_y),
            (int(width * 0.82), int(height * 0.38)),
            (int(width * 0.18), int(height * 0.38)),
        ],
        fill="#F7FAFF",
    )
    stripe_width = max(1, int(width * 0.105))
    for index in range(8):
        left = int(width * 0.08) + index * stripe_width
        right = min(int(width * 0.92), left + stripe_width)
        if index % 2 == 0:
            draw.polygon(
                [
                    (left, stall_y),
                    (right, stall_y),
                    (right - int(width * 0.02), int(height * 0.38)),
                    (left + int(width * 0.02), int(height * 0.38)),
                ],
                fill="#F2C766",
            )

    people = (
        (int(width * 0.27), int(height * 0.48), "#F2C3A2", "#E88935"),
        (int(width * 0.52), int(height * 0.43), "#70422F", "#0B2440"),
        (int(width * 0.73), int(height * 0.51), "#A96E48", "#1F8B6A"),
    )
    for center_x, center_y, skin, clothing in people:
        radius = int(width * 0.075)
        draw.ellipse(
            (center_x - radius, center_y - radius, center_x + radius, center_y + radius),
            fill=skin,
        )
        draw.rounded_rectangle(
            (
                center_x - int(width * 0.12),
                center_y + radius - 4,
                center_x + int(width * 0.12),
                height + 50,
            ),
            radius=int(width * 0.08),
            fill=clothing,
        )

    for x, color in (
        (int(width * 0.16), "#DF3F42"),
        (int(width * 0.31), "#F2C766"),
        (int(width * 0.47), "#4CA85B"),
        (int(width * 0.64), "#E88935"),
        (int(width * 0.82), "#4CA85B"),
    ):
        draw.ellipse(
            (x - 28, int(height * 0.78), x + 28, int(height * 0.9)),
            fill=color,
        )
    return image


def _draw_share_card_png(
    payload: dict[str, str],
    *,
    target_url: str,
    block: Optional[int],
    eyebrow: str = "PUBLIC SHOP",
    block_label_override: str = "",
    cta_label: str = "EXPLORE SHOP",
    use_approved_shopfront: bool = False,
) -> bytes:
    image = Image.new("RGBA", (CARD_WIDTH, CARD_HEIGHT), "#EAF2F8")
    shadow = Image.new("RGBA", (CARD_WIDTH, CARD_HEIGHT), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (48, 56, 1152, 598),
        radius=42,
        fill=(0, 0, 0, 82),
    )
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))

    card_box = (44, 42, 1156, 588)
    card = _gradient_card((card_box[2] - card_box[0], card_box[3] - card_box[1]))
    card_mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(card_mask).rounded_rectangle(
        (0, 0, card.size[0], card.size[1]),
        radius=42,
        fill=255,
    )
    image.paste(card, card_box[:2], card_mask)
    draw = ImageDraw.Draw(image)

    photo_box = (724, 78, 1112, 552)
    photo_size = (photo_box[2] - photo_box[0], photo_box[3] - photo_box[1])
    hero = (
        _approved_shopfront_share_hero(photo_size, payload)
        if use_approved_shopfront
        else _share_card_hero(payload.get("hero_image_url"), photo_size)
    )
    if hero is None:
        hero = _draw_people_market_fallback(photo_size)
    photo_mask = Image.new("L", photo_size, 0)
    ImageDraw.Draw(photo_mask).rounded_rectangle(
        (0, 0, photo_size[0], photo_size[1]),
        radius=34,
        fill=255,
    )
    image.paste(hero, photo_box[:2], photo_mask)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(photo_box, radius=34, outline="#F2C766", width=4)

    photo_overlay = Image.new("RGBA", photo_size, (0, 0, 0, 0))
    overlay_draw = ImageDraw.Draw(photo_overlay)
    for y in range(photo_size[1]):
        alpha = int(max(0, (y - photo_size[1] * 0.52) / (photo_size[1] * 0.48)) * 196)
        overlay_draw.line((0, y, photo_size[0], y), fill=(6, 24, 39, alpha))
    image.paste(photo_overlay, photo_box[:2], photo_overlay)
    draw = ImageDraw.Draw(image)

    font_badge = _font(25, bold=True)
    font_eyebrow = _font(22, bold=True)
    font_title = _font(53, bold=True)
    font_market = _font(34, bold=True)
    font_trust = _font(25, bold=True)
    font_chip = _font(21, bold=True)
    font_cta = _font(27, bold=True)
    font_owner = _font(26, bold=True)
    font_price = _font(26, bold=True)

    draw.rounded_rectangle((88, 78, 226, 134), radius=28, fill="#F7FAFF")
    draw.text((124, 95), "GSN", font=font_badge, fill="#B78321")
    draw.text((252, 96), eyebrow, font=font_eyebrow, fill="#F2CF77")

    title_lines = _png_text_lines(
        payload["product_line"],
        draw=draw,
        font=font_title,
        max_width=582,
        max_lines=2,
    )
    after_title = _draw_lines(
        draw,
        title_lines,
        x=88,
        y=174,
        font=font_title,
        fill="#FFFFFF",
        gap=8,
    )

    after_market = after_title
    if payload.get("suppress_shop_name") != "1":
        font_market, market_lines = _fitted_png_text_lines(
            payload["shop_name"],
            draw=draw,
            max_width=586,
            max_lines=2,
            initial_size=34,
            minimum_size=20,
        )
        after_market = _draw_lines(
            draw,
            market_lines,
            x=92,
            y=after_title + 14,
            font=font_market,
            fill="#D8E7F5",
            gap=4,
        )

    trust_lines = _png_text_lines(
        payload.get("trust_line", "Open the current public record"),
        draw=draw,
        font=font_trust,
        max_width=585,
        max_lines=2,
    )
    _draw_lines(
        draw,
        trust_lines,
        x=92,
        y=after_market + 18,
        font=font_trust,
        fill="#F2CF77",
        gap=3,
    )

    if payload.get("suppress_owner_label") != "1":
        owner_label = _safe_str(payload.get("owner_name"), "GSN member")
        owner_lines = _png_text_lines(
            owner_label,
            draw=draw,
            font=font_owner,
            max_width=318,
            max_lines=1,
        )
        draw.rounded_rectangle((752, 462, 1084, 528), radius=22, fill=(6, 24, 39, 218))
        _draw_lines(
            draw,
            owner_lines,
            x=774,
            y=482,
            font=font_owner,
            fill="#FFFFFF",
            gap=0,
        )

    price = _safe_str(payload.get("price"))
    if price:
        price_width = int(_text_width(draw, price, font_price))
        price_left = 88 if use_approved_shopfront else max(752, 1084 - price_width - 44)
        price_top = 400 if use_approved_shopfront else 98
        price_right = price_left + price_width + 44 if use_approved_shopfront else 1084
        draw.rounded_rectangle(
            (price_left, price_top, price_right, price_top + 56),
            radius=28,
            fill="#F2C766",
        )
        draw.text((price_left + 22, price_top + 16), price, font=font_price, fill="#07172C")

    cta_width = max(252, int(_text_width(draw, cta_label, font_cta)) + 92)
    draw.rounded_rectangle(
        (88, 476, 88 + cta_width, 544),
        radius=34,
        fill="#F2C766",
    )
    draw.text((122, 496), cta_label, font=font_cta, fill="#07172C")
    arrow_left = 88 + cta_width - 48
    draw.line((arrow_left - 12, 510, arrow_left + 12, 510), fill="#07172C", width=6)
    draw.line((arrow_left + 1, 499, arrow_left + 14, 510, arrow_left + 1, 521), fill="#07172C", width=6, joint="curve")

    block_label = block_label_override or (f"Block {int(block)}" if block else "Public shop")
    block_width = int(_text_width(draw, block_label, font_chip)) + 44
    chip_left = 88 + cta_width + 18
    if chip_left + block_width < 704:
        draw.rounded_rectangle(
            (chip_left, 486, chip_left + block_width, 538),
            radius=26,
            fill="#0B2D4A",
            outline="#D6AA45",
            width=2,
        )
        draw.text((chip_left + 22, 502), block_label, font=font_chip, fill="#F2CF77")

    out = BytesIO()
    image.convert("RGB").save(out, format="PNG", optimize=True)
    return out.getvalue()

def _draw_public_shop_share_card_png(payload: dict[str, str]) -> bytes:
    card_payload = dict(payload)
    card_payload["product_line"] = card_payload.get("business_name") or card_payload["shop_name"]
    card_payload["trust_line"] = (
        card_payload.get("community_name")
        or "Current shop, products and services"
    )
    card_payload["suppress_owner_label"] = "1"
    card_payload["suppress_shop_name"] = "1"
    return _draw_share_card_png(
        card_payload,
        target_url=card_payload.get("target_url", ""),
        block=None,
        eyebrow="MY GSN SHOP",
        block_label_override="Current shop",
        cta_label="VIEW MY GSN SHOP",
        use_approved_shopfront=True,
    )


def _draw_public_shop_share_story_png(payload: dict[str, str]) -> bytes:
    image = Image.new("RGBA", (STORY_WIDTH, STORY_HEIGHT), "#061827")
    draw = ImageDraw.Draw(image, "RGBA")
    draw.rounded_rectangle((52, 54, 300, 136), radius=40, fill="#F7FAFF")
    draw.text((112, 78), "GSN", font=_font(36, bold=True), fill="#B78321")
    draw.text((72, 182), "MY GSN SHOP", font=_font(28, bold=True), fill="#F2CF77")

    hero_box = (52, 254, STORY_WIDTH - 52, 1350)
    hero_size = (hero_box[2] - hero_box[0], hero_box[3] - hero_box[1])
    hero = _approved_shopfront_share_hero(hero_size, payload) or _draw_people_market_fallback(hero_size)
    hero_mask = Image.new("L", hero_size, 0)
    ImageDraw.Draw(hero_mask).rounded_rectangle((0, 0, hero_size[0], hero_size[1]), radius=42, fill=255)
    image.paste(hero, hero_box[:2], hero_mask)
    draw.rounded_rectangle(hero_box, radius=42, outline="#F2C766", width=5)

    panel = (52, 1412, STORY_WIDTH - 52, 1838)
    draw.rounded_rectangle(panel, radius=42, fill=(4, 21, 38, 238), outline="#D6AA45", width=3)
    display_name = _safe_str(payload.get("shop_name"), "GSN public shop")
    name_font, name_lines = _fitted_png_text_lines(
        display_name,
        draw=draw,
        max_width=panel[2] - panel[0] - 56,
        max_lines=3,
        initial_size=62,
        minimum_size=30,
    )
    after_name = _draw_lines(
        draw,
        name_lines,
        x=80,
        y=1468,
        font=name_font,
        fill="#FFFFFF",
        gap=4,
    )
    draw.text((80, min(after_name + 22, 1690)), "Open My GSN Shop on GSN", font=_font(28, bold=True), fill="#F2CF77")
    draw.text((80, 1776), "Products, services and shop updates", font=_font(24, bold=True), fill="#D8E7F5")

    out = BytesIO()
    image.convert("RGB").save(out, format="PNG", optimize=True)
    return out.getvalue()


def _identity_initials(value: str) -> str:
    words = [word for word in _safe_str(value).split() if word]
    initials = "".join(word[0] for word in words[:2]).upper()
    return initials or "GSN"


def _draw_identity_share_card_png(payload: dict[str, str]) -> bytes:
    image = Image.new("RGBA", (CARD_WIDTH, CARD_HEIGHT), "#EAF2F8")
    shadow = Image.new("RGBA", image.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (48, 58, 1152, 600),
        radius=42,
        fill=(0, 0, 0, 82),
    )
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))

    card_box = (44, 42, 1156, 588)
    card = _gradient_card((card_box[2] - card_box[0], card_box[3] - card_box[1]))
    card_mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(card_mask).rounded_rectangle(
        (0, 0, card.size[0], card.size[1]),
        radius=42,
        fill=255,
    )
    image.paste(card, card_box[:2], card_mask)
    draw = ImageDraw.Draw(image, "RGBA")
    draw.rounded_rectangle(card_box, radius=42, outline="#D6AA45", width=4)

    draw.rounded_rectangle((82, 76, 218, 130), radius=27, fill="#F7FAFF")
    draw.text((116, 91), "GSN", font=_font(25, bold=True), fill="#B78321")
    draw.text(
        (244, 92),
        "GLOBAL SUPPORT NETWORK",
        font=_font(22, bold=True),
        fill="#F2CF77",
    )
    draw.text(
        (826, 94),
        "PEOPLE  |  TRUST  |  OPPORTUNITY",
        font=_font(16, bold=True),
        fill="#D8E7F5",
    )

    photo_box = (82, 158, 394, 496)
    photo_size = (photo_box[2] - photo_box[0], photo_box[3] - photo_box[1])
    portrait = _identity_profile_hero(payload.get("profile_image_url"), photo_size)
    photo_mask = Image.new("L", photo_size, 0)
    ImageDraw.Draw(photo_mask).rounded_rectangle(
        (0, 0, photo_size[0], photo_size[1]),
        radius=34,
        fill=255,
    )
    if portrait is not None:
        image.paste(portrait, photo_box[:2], photo_mask)
    else:
        placeholder = Image.new("RGBA", photo_size, "#12314D")
        placeholder_draw = ImageDraw.Draw(placeholder)
        initials = _identity_initials(payload["display_name"])
        initials_font = _font(82, bold=True)
        initials_box = placeholder_draw.textbbox((0, 0), initials, font=initials_font)
        initials_x = (photo_size[0] - (initials_box[2] - initials_box[0])) / 2
        initials_y = (photo_size[1] - (initials_box[3] - initials_box[1])) / 2 - 10
        placeholder_draw.text(
            (initials_x, initials_y),
            initials,
            font=initials_font,
            fill="#FFFFFF",
        )
        image.paste(placeholder, photo_box[:2], photo_mask)
    draw = ImageDraw.Draw(image, "RGBA")
    draw.rounded_rectangle(photo_box, radius=34, outline="#F2C766", width=5)

    content_x = 446
    draw.text(
        (content_x, 166),
        "NETWORK MEMBER",
        font=_font(22, bold=True),
        fill="#F2CF77",
    )
    name_font = _font(58, bold=True)
    name_lines = _png_text_lines(
        payload["display_name"],
        draw=draw,
        font=name_font,
        max_width=650,
        max_lines=2,
    )
    after_name = _draw_lines(
        draw,
        name_lines,
        x=content_x,
        y=202,
        font=name_font,
        fill="#FFFFFF",
        gap=2,
    )

    id_label_y = min(max(after_name + 20, 324), 350)
    draw.text(
        (content_x, id_label_y),
        "GSN ID",
        font=_font(21, bold=True),
        fill="#AFC4D8",
    )
    draw.text(
        (content_x, id_label_y + 34),
        payload["gmfn_id"],
        font=_font(35, bold=True),
        fill="#F6D276",
    )

    draw.rounded_rectangle(
        (content_x, 418, 824, 466),
        radius=24,
        fill=(33, 84, 126, 122),
        outline="#7DD3FC",
        width=3,
    )
    draw.text(
        (content_x + 24, 431),
        "GSN IDENTITY REFERENCE",
        font=_font(19, bold=True),
        fill="#FFFFFF",
    )

    cta_label = "OPEN MY GSN CARD"
    cta_font = _font(25, bold=True)
    cta_width = int(_text_width(draw, cta_label, cta_font)) + 92
    draw.rounded_rectangle(
        (content_x, 486, content_x + cta_width, 544),
        radius=29,
        fill="#F2C766",
    )
    draw.text(
        (content_x + 30, 502),
        cta_label,
        font=cta_font,
        fill="#07172C",
    )
    arrow_x = content_x + cta_width - 42
    draw.line((arrow_x - 15, 515, arrow_x + 10, 515), fill="#07172C", width=5)
    draw.line((arrow_x, 505, arrow_x + 12, 515, arrow_x, 525), fill="#07172C", width=5, joint="curve")

    boundary = "GSN membership reference. Not government ID, credit approval, payment guarantee, or future behaviour proof."
    draw.text(
        (82, 550),
        boundary,
        font=_font(16, bold=True),
        fill="#D8E7F5",
    )

    out = BytesIO()
    image.convert("RGB").save(out, format="PNG", optimize=True)
    return out.getvalue()


def _draw_trustslip_card_png(payload: dict[str, str]) -> bytes:
    image = _gradient_card((CARD_WIDTH, CARD_HEIGHT))
    draw = ImageDraw.Draw(image)

    font_kicker = _font(28, bold=True)
    font_title = _font(72, bold=True)
    font_purpose = _font(48, bold=True)
    font_scope = _font(34, bold=True)
    font_cta = _font(32, bold=True)
    font_code = _font(24, bold=True)

    draw.rounded_rectangle((86, 76, 284, 142), radius=33, fill="#F7FAFF")
    draw.text((128, 96), "GSN", font=_font(30, bold=True), fill="#D6AA45")
    draw.text((314, 98), "GLOBAL SUPPORT NETWORK", font=font_kicker, fill="#F7FAFF")

    trustslip_lines = _png_text_lines("TRUSTSLIP", draw=draw, font=font_title, max_width=780, max_lines=1)
    after_title = _draw_lines(draw, trustslip_lines, x=94, y=188, font=font_title, fill="#FFFFFF", gap=0)

    purpose_lines = _png_text_lines(payload["purpose"], draw=draw, font=font_purpose, max_width=760, max_lines=2)
    after_purpose = _draw_lines(draw, purpose_lines, x=98, y=after_title + 22, font=font_purpose, fill="#F2CF77", gap=4)

    scope_lines = _png_text_lines(payload["community"], draw=draw, font=font_scope, max_width=720, max_lines=2)
    _draw_lines(draw, scope_lines, x=100, y=after_purpose + 18, font=font_scope, fill="#D8E7F5", gap=4)

    for x, y, scale in ((842, 126, 0.96), (904, 306, 1.2)):
        w = int(118 * scale)
        h = int(142 * scale)
        points = [
            (x, y),
            (x + w, y + int(44 * scale)),
            (x + w, y + int(90 * scale)),
            (x + int(82 * scale), y + h),
            (x + int(36 * scale), y + h),
            (x, y + int(90 * scale)),
        ]
        draw.line([*points, points[0]], fill=(255, 255, 255, 18), width=max(2, int(4 * scale)))

    draw.ellipse((874, 228, 1002, 356), fill="#D6AA45")
    draw.line((918, 292, 958, 292), fill="#07172C", width=10)
    draw.line((944, 274, 970, 292, 944, 310), fill="#07172C", width=10, joint="curve")
    cta_text = "TAP TO VERIFY"
    cta_width = _text_width(draw, cta_text, font_cta)
    draw.text((938 - cta_width / 2, 398), cta_text, font=font_cta, fill="#FFFFFF")

    code_text = f"CODE {payload['code']}"
    code_width = int(_text_width(draw, code_text, font_code)) + 58
    draw.rounded_rectangle((92, 520, min(92 + code_width, 1110), 574), radius=27, fill="#0B2D4A", outline="#D6AA45", width=2)
    draw.text((122, 535), code_text, font=font_code, fill="#F2CF77")

    out = BytesIO()
    image.convert("RGB").save(out, format="PNG", optimize=True)
    return out.getvalue()


@router.get("/id/{gmfn_id}", response_class=HTMLResponse)
def public_identity_share_preview(
    gmfn_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> HTMLResponse:
    payload = _identity_preview_payload(db, gmfn_id=gmfn_id)
    share_url = _identity_share_page_url(request, payload["gmfn_id"])
    image_url = _identity_share_card_url(request, payload["gmfn_id"])
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(payload["target_url"], quote=True)

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="profile" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GSN identity card" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="0;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ display: inline-flex; min-height: 48px; align-items: center; justify-content: center; padding: 0 24px; border-radius: 24px; background: #D6AA45; color: #07172C; font-weight: 900; text-decoration: none; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening this GSN card...</p>
      <p><a href="{target}">Continue to GSN</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/id/{gmfn_id}/card.png")
def public_identity_share_card_png(
    gmfn_id: str,
    db: Session = Depends(get_db),
) -> Response:
    payload = _identity_preview_payload(db, gmfn_id=gmfn_id)
    png = _draw_identity_share_card_png(payload)
    return Response(
        content=png,
        media_type="image/png",
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/trustslip/{share_ref}", response_class=HTMLResponse)
def public_trustslip_share_preview(
    share_ref: str,
    request: Request,
    db: Session = Depends(get_db),
) -> HTMLResponse:
    payload = _trustslip_preview_payload(db, share_ref)
    target_url = payload["target_url"]
    share_url = _trustslip_share_page_url(request, share_ref)
    image_url = _trustslip_share_card_url(request, share_ref)
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(target_url, quote=True)

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GSN TrustSlip verification poster" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="1;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ color: #0B4EA2; font-weight: 800; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening the GSN TrustSlip...</p>
      <p><a href="{target}">Open TrustSlip now</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/trustslip/{share_ref}/card.png")
def public_trustslip_share_card_png(
    share_ref: str,
    db: Session = Depends(get_db),
) -> Response:
    payload = _trustslip_preview_payload(db, share_ref)
    png = _draw_trustslip_card_png(payload)
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/join/{code}", response_class=HTMLResponse)
def public_join_invite_share_preview(
    code: str,
    request: Request,
    community_code: Optional[str] = Query(default=None),
    qr_policy: Optional[str] = Query(default=None),
    entry_policy: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    policy = _safe_str(qr_policy) or _safe_str(entry_policy)
    payload = _join_invite_preview_payload(
        db,
        code=code,
        community_code=_safe_str(community_code),
    )
    target_url = payload["target_url"]
    share_url = _join_share_page_url(
        request,
        payload["invite_code"],
        community_code=payload["gmfn_id"],
        qr_policy=policy,
    )
    image_url = _join_share_card_url(
        request,
        payload["invite_code"],
        community_code=payload["gmfn_id"],
        qr_policy=policy,
    )
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(target_url, quote=True)
    shop_name = escape(payload["shop_name"])
    image_alt = escape(f"{payload['shop_name']} shop preview")

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GSN community invite poster" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="1;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ color: #0B4EA2; font-weight: 800; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening the GSN invite...</p>
      <p><a href="{target}">Open invite now</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/join/{code}/card.png")
def public_join_invite_share_card_png(
    code: str,
    request: Request,
    community_code: Optional[str] = Query(default=None),
    qr_policy: Optional[str] = Query(default=None),
    entry_policy: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    payload = _join_invite_preview_payload(
        db,
        code=code,
        community_code=_safe_str(community_code),
    )
    if payload.get("shopfront_card") == "1":
        png = _draw_public_shop_share_card_png(payload)
    else:
        png = _draw_share_card_png(
            payload,
            target_url=payload["target_url"],
            block=None,
            eyebrow="GSN INVITE",
            block_label_override=payload["card_label"],
            cta_label=payload["cta_label"],
        )
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )

@router.get("/vault-request/{gmfn_id}", response_class=HTMLResponse)
def public_vault_request_share_preview(
    gmfn_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> HTMLResponse:
    payload = _vault_request_payload(db, gmfn_id=gmfn_id)
    target_url = _vault_request_frontend_url(payload["gmfn_id"])
    share_url = _vault_request_page_url(request, payload["gmfn_id"])
    image_url = _vault_request_card_url(request, payload["gmfn_id"])
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(target_url, quote=True)

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GSN Private Vault request poster" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="1;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ color: #0B4EA2; font-weight: 800; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening the GSN Private Vault request...</p>
      <p><a href="{target}">Open Vault request now</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/vault-request/{gmfn_id}/card.png")
def public_vault_request_share_card_png(
    gmfn_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    payload = _vault_request_payload(db, gmfn_id=gmfn_id)
    target_url = _vault_request_frontend_url(payload["gmfn_id"])
    png = _draw_share_card_png(
        payload,
        target_url=target_url,
        block=None,
        eyebrow="PRIVATE VAULT",
        block_label_override="Vault request",
        cta_label="OPEN REQUEST",
    )
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )



@router.get("/shop-update/{entry_id}", response_class=HTMLResponse)
def public_shop_update_share_preview(
    entry_id: int,
    request: Request,
    gsn_share: str = Query(default="share_shop_update", max_length=80),
    gsn_channel: str = Query(default="", max_length=80),
    utm_source: str = Query(default="gsn_shop_diary", max_length=80),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    payload = _shop_update_payload(db, entry_id=entry_id)
    target_url = _shop_frontend_url(
        payload["gmfn_id"],
        diary_entry_id=entry_id,
        gsn_share=gsn_share or "share_shop_update",
        gsn_channel=gsn_channel,
        utm_source=utm_source or "gsn_shop_diary",
    )
    share_url = _shop_update_page_url(
        request,
        entry_id,
        gsn_share=gsn_share,
        gsn_channel=gsn_channel,
        utm_source=utm_source,
    )
    image_url = _shop_update_card_url(request, entry_id)
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(target_url, quote=True)

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="GSN Shop Update poster" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="1;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ color: #0B4EA2; font-weight: 800; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening this live GSN Shop Update...</p>
      <p><a href="{target}">Open update now</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=60"},
    )


@router.get("/shop-update/{entry_id}/card.png")
def public_shop_update_share_card_png(
    entry_id: int,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    payload = _shop_update_payload(db, entry_id=entry_id)
    target_url = _shop_frontend_url(
        payload["gmfn_id"],
        diary_entry_id=entry_id,
        gsn_share="share_shop_update",
        utm_source="gsn_shop_diary",
    )
    png = _draw_share_card_png(
        payload,
        target_url=target_url,
        block=None,
        eyebrow="SHOP UPDATE",
        block_label_override="Live update",
        cta_label="OPEN UPDATE",
    )
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=60"},
    )


@router.get("/demand/{request_id}", response_class=HTMLResponse)
def public_demand_share_preview(
    request_id: int,
    request: Request,
    db: Session = Depends(get_db),
) -> HTMLResponse:
    payload = _demand_share_payload(db, request_id=int(request_id))
    share_url = _demand_share_page_url(request, int(request_id))
    title = escape(payload["title"])
    description = escape(payload["description"])
    area = escape(payload["area"])
    owner_name = escape(payload["owner_name"])
    area_line = f"<p><strong>Area:</strong> {area}</p>" if area else ""
    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
  </head>
  <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#061827;color:#fff;font-family:Arial,sans-serif">
    <main style="max-width:620px;margin:24px;padding:28px;border-radius:28px;background:#fff;color:#07172C">
      <p style="color:#8a6400;font-weight:800;letter-spacing:.08em">GSN PUBLIC DEMANDBOX</p>
      <h1>{title}</h1>
      <p>{description}</p>
      <p><strong>Shared by:</strong> {owner_name}</p>
      {area_line}
      <p>This is a read-only public preview. Responses remain inside the protected GSN DemandBox flow.</p>
    </main>
  </body>
</html>"""
    return HTMLResponse(content=html, headers={"Cache-Control": "public, max-age=60"})

@router.get("/shop/{gmfn_id}/open", response_class=HTMLResponse)
@router.get("/shop/{gmfn_id}", response_class=HTMLResponse)
def public_shop_share_preview(
    gmfn_id: str,
    request: Request,
    product_id: Optional[int] = Query(default=None),
    block: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    gsn_share: str = Query(default="share_shop", max_length=80),
    gsn_channel: str = Query(default="", max_length=80),
    utm_source: str = Query(default="gsn_shop_gallery", max_length=80),
) -> HTMLResponse:
    payload = _preview_payload(db, gmfn_id=gmfn_id, product_id=product_id)
    target_url = _shop_frontend_url(
        payload["gmfn_id"],
        product_id=product_id,
        block=block,
        gsn_share=gsn_share,
        gsn_channel=gsn_channel,
        utm_source=utm_source,
    )
    share_url = _share_page_url(request, payload["gmfn_id"], product_id=product_id, block=block)
    image_url = _share_card_url(request, payload["gmfn_id"], product_id=product_id, block=block)
    title = escape(payload["title"])
    description = escape(payload["description"])
    target = escape(target_url, quote=True)
    shop_name = escape(payload["shop_name"])
    image_alt = escape(f"{payload['shop_name']} shop preview")

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content="{description}" />
    <link rel="canonical" href="{escape(share_url, quote=True)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Global Support Network" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{description}" />
    <meta property="og:url" content="{escape(share_url, quote=True)}" />
    <meta property="og:image" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:secure_url" content="{escape(image_url, quote=True)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="{image_alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{description}" />
    <meta name="twitter:image" content="{escape(image_url, quote=True)}" />
    <meta http-equiv="refresh" content="0;url={target}" />
    <style>
      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: #061827; color: #fff; font-family: Arial, sans-serif; }}
      main {{ max-width: 620px; margin: 24px; padding: 28px; border-radius: 28px; background: #fff; color: #07172C; }}
      a {{ display: inline-flex; min-height: 48px; align-items: center; justify-content: center; padding: 0 24px; border-radius: 24px; background: #D6AA45; color: #07172C; font-weight: 900; text-decoration: none; }}
    </style>
  </head>
  <body>
    <main>
      <p>Opening {shop_name} on GSN...</p>
      <p><a href="{target}">Open My GSN Shop</a></p>
    </main>
  </body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/shop/{gmfn_id}/live.mp4")
def public_shop_share_video(
    gmfn_id: str,
    db: Session = Depends(get_db),
) -> FileResponse:
    owner = _get_share_owner(db, gmfn_id)
    shop = _get_share_shop(db, owner) if owner else None
    if owner is None or shop is None:
        raise HTTPException(status_code=404, detail="Public shop not found.")

    try:
        cache_path = _public_shop_share_video_path(owner=owner, shop=shop)
    except OSError as exc:
        raise HTTPException(
            status_code=503,
            detail="The live shop video is temporarily unavailable.",
        ) from exc

    if not cache_path.is_file() or cache_path.stat().st_size <= 0:
        with PUBLIC_SHOP_SHARE_VIDEO_RENDER_LOCK:
            if not cache_path.is_file() or cache_path.stat().st_size <= 0:
                temporary_path = cache_path.with_name(
                    f"{cache_path.stem}-{uuid.uuid4().hex}.rendering.mp4"
                )
                try:
                    render_public_shop_share_video(
                        temporary_path,
                        shop_name=_safe_str(
                            getattr(shop, "name", None),
                            "GSN public shop",
                        ),
                    )
                    os.replace(temporary_path, cache_path)
                    _prune_public_shop_share_video_cache(cache_path.parent)
                except MediaQualityError as exc:
                    temporary_path.unlink(missing_ok=True)
                    raise HTTPException(status_code=503, detail=str(exc)) from exc
                except OSError as exc:
                    temporary_path.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=503,
                        detail="The live shop video is temporarily unavailable.",
                    ) from exc

    owner_id = _safe_str(getattr(owner, "gmfn_id", None), "GSN-shop")
    return FileResponse(
        path=cache_path,
        media_type="video/mp4",
        filename=f"{owner_id}-My-GSN-Shop.mp4",
        content_disposition_type="inline",
        headers={
            "Cache-Control": "public, max-age=300",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/shop/{gmfn_id}/card.png")
def public_shop_share_card_png(
    gmfn_id: str,
    request: Request,
    product_id: Optional[int] = Query(default=None),
    block: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    payload = _preview_payload(db, gmfn_id=gmfn_id, product_id=product_id)
    if product_id is None:
        png = _draw_public_shop_share_card_png(payload)
    else:
        target_url = _shop_frontend_url(payload["gmfn_id"], product_id=product_id, block=block)
        card_payload = dict(payload)
        card_payload["suppress_owner_label"] = "1"
        png = _draw_share_card_png(
            card_payload,
            target_url=target_url,
            block=block,
            cta_label="VIEW MY GSN SHOP",
            use_approved_shopfront=True,
        )
    return Response(
        content=png,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/shop/{gmfn_id}/story.png")
def public_shop_share_story_png(
    gmfn_id: str,
    db: Session = Depends(get_db),
) -> Response:
    payload = _preview_payload(db, gmfn_id=gmfn_id, product_id=None)
    return Response(
        content=_draw_public_shop_share_story_png(payload),
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/shop/{gmfn_id}/card.svg")
def public_shop_share_card(
    gmfn_id: str,
    request: Request,
    product_id: Optional[int] = Query(default=None),
    block: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    payload = _preview_payload(db, gmfn_id=gmfn_id, product_id=product_id)
    title_lines = _svg_text_lines(payload["shop_name"], max_chars=26, max_lines=2)
    product_lines = _svg_text_lines(payload["product_line"], max_chars=34, max_lines=2)
    desc_lines = _svg_text_lines(payload["description"], max_chars=58, max_lines=3)
    price = payload["price"]
    block_label = f"Block {int(block)}" if block else "Public shop"

    def tspans(lines: list[str], *, x: int, y: int, size: int, color: str, weight: int = 800, gap: int = 1) -> str:
        out = []
        for index, line in enumerate(lines):
            out.append(
                f'<text x="{x}" y="{y + index * int(size * (1.15 + gap * 0.02))}" '
                f'fill="{color}" font-size="{size}" font-weight="{weight}" '
                f'font-family="Arial, sans-serif">{escape(line)}</text>'
            )
        return "\n".join(out)

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#061827"/>
      <stop offset="58%" stop-color="#08233A"/>
      <stop offset="100%" stop-color="#0B2D4A"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFE28A"/>
      <stop offset="65%" stop-color="#D6AA45"/>
      <stop offset="100%" stop-color="#B78321"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000000" flood-opacity="0.28"/>
    </filter>
  </defs>
  <rect width="1200" height="630" fill="#F7FAFF"/>
  <rect x="42" y="42" width="1116" height="546" rx="42" fill="url(#bg)" filter="url(#shadow)"/>
  <circle cx="992" cy="130" r="120" fill="#FFFFFF" opacity="0.05"/>
  <circle cx="1044" cy="500" r="156" fill="#D6AA45" opacity="0.08"/>
  <rect x="94" y="88" width="168" height="62" rx="31" fill="#FFFFFF" opacity="0.10"/>
  <text x="130" y="129" fill="#F2CF77" font-size="26" font-weight="950" font-family="Arial, sans-serif">GSN</text>
  <text x="284" y="127" fill="#D8E7F5" font-size="20" font-weight="900" letter-spacing="4" font-family="Arial, sans-serif">GLOBAL SUPPORT NETWORK</text>
  <rect x="94" y="178" width="90" height="90" rx="26" fill="#FFFFFF" opacity="0.10" stroke="#D6AA45" stroke-opacity="0.55" stroke-width="3"/>
  <path d="M139 205 L166 217 V236 C166 253 154 265 139 270 C124 265 112 253 112 236 V217 Z" fill="none" stroke="#F2CF77" stroke-width="7" stroke-linejoin="round"/>
  <path d="M126 238 L136 248 L154 225" fill="none" stroke="#F2CF77" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  {tspans(title_lines, x=214, y=218, size=48, color="#FFFFFF", weight=950)}
  <text x="94" y="326" fill="#F2CF77" font-size="22" font-weight="950" letter-spacing="3" font-family="Arial, sans-serif">{escape(block_label.upper())}</text>
  {tspans(product_lines, x=94, y=382, size=34, color="#FFFFFF", weight=950)}
  {tspans(desc_lines, x=94, y=450, size=23, color="#D8E7F5", weight=750)}
  <rect x="94" y="504" width="330" height="68" rx="34" fill="url(#gold)"/>
  <text x="132" y="548" fill="#07172C" font-size="26" font-weight="950" font-family="Arial, sans-serif">VIEW MY GSN SHOP</text>
  <path d="M354 538 H386 M374 524 L390 538 L374 552" fill="none" stroke="#07172C" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="954" cy="400" r="62" fill="url(#gold)"/>
  <text x="860" y="510" fill="#FFFFFF" font-size="30" font-weight="950" font-family="Arial, sans-serif">TAP TO VIEW SHOP</text>
  {f'<rect x="910" y="305" width="196" height="76" rx="38" fill="url(#gold)"/>' if price else ''}
  {f'<text x="934" y="356" fill="#07172C" font-size="24" font-weight="950" font-family="Arial, sans-serif">{escape(price)}</text>' if price else ''}
</svg>"""

    return Response(
        content=svg,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=300"},
    )
