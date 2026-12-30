from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Optional
from urllib.parse import urlencode
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import CommunityDomain, CommunityDomainMembership, MarketplaceRequest, MarketplaceShop, ShopDiaryEntry
from app.db.pipeline_credit_models import PipelineCreditAccount, PipelineCreditLedgerEntry, PipelineCreditServiceQuote, PipelineCreditServiceVersion
from app.db.social_publication_models import (
    SocialOAuthSession,
    SocialPublication,
    SocialPublicationAttempt,
    SocialPublicationConnection,
    SocialPublicationSchedule,
    SocialPublicationCommunityRoute,
    SocialDataDeletionRequest,
    SocialPublicationCommunityCharge,
    SocialPublicationCreditReservation,
)
from app.services.payment_operations_policy import PaymentOperationsSuspended, require_payment_operations_enabled
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    InsufficientPipelineCreditError,
    PipelineCreditError,
    debit_pipeline_credits,
    get_or_create_pipeline_credit_account,
    pipeline_credit_balance,
)
from app.services.pipeline_credit_commerce_service import active_service_version


PROVIDERS = ("facebook", "linkedin")
FACEBOOK_SCOPES = ("pages_show_list", "pages_manage_posts", "pages_read_engagement")
LINKEDIN_SCOPES = ("openid", "profile", "r_organization_admin", "r_organization_social", "w_organization_social")
SESSION_TTL = timedelta(minutes=10)
MAX_RETRY_ATTEMPTS = 3
SHOP_DIARY_PUBLIC_LIVE_HOURS = 24
SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION = Decimal("1.00")
SOCIAL_PUBLICATION_SERVICE_CODE = "social_publication.community_day"
SOCIAL_PUBLICATION_TARIFF_UNIT = Decimal("1.00")
SOCIAL_PUBLICATION_WORKFLOW_KEY = "social_publication.daily"


class SocialProviderError(RuntimeError):
    def __init__(
        self,
        message: str,
        *,
        retryable: bool = False,
        provider_request_id: str | None = None,
        provider_post_id: str | None = None,
    ):
        super().__init__(message)
        self.retryable = retryable
        self.provider_request_id = provider_request_id
        self.provider_post_id = provider_post_id


class SocialPublicationCreditError(RuntimeError):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def social_publication_credit_cost(destination_count: int) -> Decimal:
    count = int(destination_count)
    if count <= 0:
        raise ValueError("At least one social destination is required")
    return (SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION * count).quantize(Decimal("0.01"))


def social_publication_community_cost(community_count: int, *, unit_cost: Decimal = SOCIAL_PUBLICATION_TARIFF_UNIT) -> Decimal:
    count = int(community_count)
    if count <= 0:
        raise ValueError("At least one eligible community is required")
    return (Decimal(str(unit_cost)) * count).quantize(Decimal("0.01"))


def _unique_ids(values: list[int] | tuple[int, ...] | None, *, field: str) -> list[int]:
    result: list[int] = []
    for value in values or []:
        try:
            item = int(value)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"{field} must contain positive integer ids") from exc
        if item <= 0:
            raise ValueError(f"{field} must contain positive integer ids")
        if item not in result:
            result.append(item)
    return result


def _timezone(value: str | None) -> ZoneInfo:
    name = str(value or "UTC").strip() or "UTC"
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError as exc:
        raise ValueError("timezone_name must be a valid IANA timezone") from exc


def _charge_day(value: datetime, timezone_name: str) -> date:
    stamp = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return stamp.astimezone(_timezone(timezone_name)).date()


def _eligible_community_rows(db: Session, *, user_id: int, community_ids: list[int]) -> list[CommunityDomain]:
    ids = _unique_ids(community_ids, field="community_ids")
    if not ids:
        raise ValueError("Select at least one eligible GSN Community Domain")
    rows = (
        db.query(CommunityDomain)
        .outerjoin(
            CommunityDomainMembership,
            (CommunityDomainMembership.community_domain_id == CommunityDomain.id)
            & (CommunityDomainMembership.user_id == int(user_id))
            & (CommunityDomainMembership.status == "active"),
        )
        .filter(CommunityDomain.id.in_(ids))
        .filter(CommunityDomain.status == "active")
        .filter(or_(CommunityDomain.owner_user_id == int(user_id), CommunityDomainMembership.id.is_not(None)))
        .order_by(CommunityDomain.id.asc())
        .all()
    )
    if len(rows) != len(ids):
        raise ValueError("One or more selected communities are unavailable or you no longer have access")
    return rows


def eligible_social_communities(db: Session, *, user_id: int) -> list[dict[str, Any]]:
    rows = (
        db.query(CommunityDomain, CommunityDomainMembership.role)
        .outerjoin(
            CommunityDomainMembership,
            (CommunityDomainMembership.community_domain_id == CommunityDomain.id)
            & (CommunityDomainMembership.user_id == int(user_id))
            & (CommunityDomainMembership.status == "active"),
        )
        .filter(CommunityDomain.status == "active")
        .filter(or_(CommunityDomain.owner_user_id == int(user_id), CommunityDomainMembership.id.is_not(None)))
        .order_by(CommunityDomain.display_name.asc(), CommunityDomain.id.asc())
        .all()
    )
    return [
        {
            "id": int(domain.id),
            "display_name": domain.display_name,
            "domain_name": domain.domain_name,
            "role": "owner" if int(domain.owner_user_id) == int(user_id) else (role or "member"),
            "status": domain.status,
            "verification_status": domain.verification_status,
        }
        for domain, role in rows
    ]


def _ensure_social_publication_service(db: Session, *, actor_user_id: int) -> PipelineCreditServiceVersion:
    current = active_service_version(db, service_code=SOCIAL_PUBLICATION_SERVICE_CODE, region_code="global")
    if current is not None:
        return current
    latest = (
        db.query(PipelineCreditServiceVersion)
        .filter(PipelineCreditServiceVersion.service_code == SOCIAL_PUBLICATION_SERVICE_CODE)
        .filter(PipelineCreditServiceVersion.region_code == "global")
        .order_by(PipelineCreditServiceVersion.version.desc(), PipelineCreditServiceVersion.id.desc())
        .first()
    )
    row = PipelineCreditServiceVersion(
        service_code=SOCIAL_PUBLICATION_SERVICE_CODE,
        service_label="Managed social promotion",
        region_code="global",
        version=int(latest.version) + 1 if latest else 1,
        pricing_mode="fixed_credits",
        credit_cost=SOCIAL_PUBLICATION_TARIFF_UNIT,
        cash_reference_amount=None,
        cash_reference_currency=None,
        duration_days=1,
        unit_label="community-day",
        status="active",
        terms_json=json.dumps(
            {"tariff_basis": "community_day", "manual_sharing": "free", "organic_reach_not_targeted": True},
            sort_keys=True,
            separators=(",", ":"),
        ),
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.flush()
    return row


def issue_social_publication_quote(
    db: Session,
    *,
    actor_user_id: int,
    connection_ids: list[int],
    community_ids: list[int],
    source_type: str,
    source_reference: str,
    timezone_name: str,
    commitment_days: int,
    idempotency_key: str,
    run_until_paused: bool = False,
) -> PipelineCreditServiceQuote:
    connections = _unique_ids(connection_ids, field="connection_ids")
    communities = _eligible_community_rows(db, user_id=int(actor_user_id), community_ids=community_ids)
    if not connections:
        raise ValueError("Select at least one authorised social destination")
    selected_connections = (
        db.query(SocialPublicationConnection)
        .filter(SocialPublicationConnection.user_id == int(actor_user_id))
        .filter(SocialPublicationConnection.id.in_(connections))
        .filter(SocialPublicationConnection.status == "connected")
        .all()
    )
    if len(selected_connections) != len(connections):
        raise ValueError("All selected destinations must be active connections owned by this merchant")
    if int(commitment_days) < 1 or int(commitment_days) > 365:
        raise ValueError("commitment_days must be between 1 and 365")
    zone = _timezone(timezone_name)
    service = _ensure_social_publication_service(db, actor_user_id=int(actor_user_id))
    credit_account = get_or_create_pipeline_credit_account(
        db,
        owner_type="user",
        owner_user_id=int(actor_user_id),
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        currency="PC",
    )
    credit_market = str(getattr(credit_account, "pricing_region", None) or "global").strip().lower() or "global"
    unit_cost = Decimal(str(service.credit_cost)).quantize(Decimal("0.01"))
    daily_cost = social_publication_community_cost(len(communities), unit_cost=unit_cost)
    safe_context = {
        "tariff_basis": "community_day",
        "tariff_version": int(service.version),
        "tariff_unit_credit_cost": f"{unit_cost:.2f}",
        "community_ids": [int(row.id) for row in communities],
        "community_names": [str(row.display_name) for row in communities],
        "connection_ids": connections,
        "destination_names": [str(row.destination_name) for row in sorted(selected_connections, key=lambda row: row.id)],
        "source_type": str(source_type),
        "source_reference": str(source_reference),
        "timezone_name": zone.key,
        "commitment_days": int(commitment_days),
        "run_until_paused": bool(run_until_paused),
        "daily_credit_cost": f"{daily_cost:.2f}",
        "total_commitment_credit_cost": f"{(daily_cost * int(commitment_days)).quantize(Decimal('0.01')):.2f}",
        "credit_market": credit_market,
        "manual_sharing_free": True,
        "organic_reach_not_targeted": True,
    }
    fingerprint = hashlib.sha256(json.dumps(safe_context, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
    existing = (
        db.query(PipelineCreditServiceQuote)
        .filter(PipelineCreditServiceQuote.actor_user_id == int(actor_user_id))
        .filter(PipelineCreditServiceQuote.idempotency_key == str(idempotency_key))
        .first()
    )
    if existing is not None:
        if existing.request_fingerprint != fingerprint:
            raise ValueError("This social publishing quote key was already used for different details")
        return existing
    quote = PipelineCreditServiceQuote(
        quote_key=f"spq_{secrets.token_urlsafe(24)}",
        actor_user_id=int(actor_user_id),
        account_id=int(credit_account.id),
        service_version_id=int(service.id),
        service_code=SOCIAL_PUBLICATION_SERVICE_CODE,
        region_code=credit_market,
        quantity=len(communities) * int(commitment_days),
        unit_credit_cost=unit_cost,
        total_credit_cost=(daily_cost * int(commitment_days)).quantize(Decimal("0.01")),
        context_json=json.dumps(safe_context, sort_keys=True, separators=(",", ":")),
        status="issued",
        expires_at=_now() + timedelta(minutes=15),
        idempotency_key=str(idempotency_key),
        request_fingerprint=fingerprint,
        created_at=_now(),
    )
    db.add(quote)
    db.commit()
    db.refresh(quote)
    return quote


def social_publication_quote_out(quote: PipelineCreditServiceQuote) -> dict[str, Any]:
    context = json.loads(quote.context_json or "{}")
    return {
        "quote_key": quote.quote_key,
        "service_code": quote.service_code,
        "tariff_version": int(context.get("tariff_version") or 0),
        "tariff_basis": context.get("tariff_basis"),
        "communities": [
            {"id": int(item), "name": name}
            for item, name in zip(context.get("community_ids") or [], context.get("community_names") or [])
        ],
        "destination_ids": [int(item) for item in context.get("connection_ids") or []],
        "destination_names": list(context.get("destination_names") or []),
        "timezone_name": context.get("timezone_name") or "UTC",
        "commitment_days": int(context.get("commitment_days") or 1),
        "run_until_paused": bool(context.get("run_until_paused")),
        "daily_credit_cost": str(context.get("daily_credit_cost") or "0.00"),
        "total_commitment_credit_cost": str(context.get("total_commitment_credit_cost") or "0.00"),
        "credit_market": context.get("credit_market") or quote.region_code or "global",
        "expires_at": quote.expires_at.isoformat() if quote.expires_at else None,
        "manual_sharing_free": bool(context.get("manual_sharing_free")),
        "organic_reach_not_targeted": bool(context.get("organic_reach_not_targeted")),
    }


def _env(name: str) -> str:
    return str(os.getenv(name, "") or "").strip()


def _fernet() -> Fernet:
    key = _env("GSN_SOCIAL_TOKEN_ENCRYPTION_KEY")
    if not key:
        raise RuntimeError("GSN_SOCIAL_TOKEN_ENCRYPTION_KEY is not configured")
    try:
        return Fernet(key.encode("ascii"))
    except Exception as exc:
        raise RuntimeError("GSN_SOCIAL_TOKEN_ENCRYPTION_KEY is invalid") from exc


def encrypt_secret(value: str) -> str:
    if not value:
        raise ValueError("Cannot encrypt an empty provider secret")
    return _fernet().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_secret(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeDecodeError, ValueError) as exc:
        raise RuntimeError("Stored provider secret could not be decrypted") from exc


def _provider_config(provider: str) -> dict[str, str]:
    if provider == "facebook":
        return {
            "client_id": _env("GSN_SOCIAL_FACEBOOK_APP_ID"),
            "client_secret": _env("GSN_SOCIAL_FACEBOOK_APP_SECRET"),
            "config_id": _env("GSN_SOCIAL_FACEBOOK_CONFIG_ID"),
            "redirect_uri": _env("GSN_SOCIAL_FACEBOOK_REDIRECT_URI"),
            "version": _env("GSN_SOCIAL_FACEBOOK_GRAPH_VERSION"),
            "authorize_url": "https://www.facebook.com/dialog/oauth",
            "token_url": "https://graph.facebook.com/oauth/access_token",
        }
    if provider == "linkedin":
        return {
            "client_id": _env("GSN_SOCIAL_LINKEDIN_CLIENT_ID"),
            "client_secret": _env("GSN_SOCIAL_LINKEDIN_CLIENT_SECRET"),
            "redirect_uri": _env("GSN_SOCIAL_LINKEDIN_REDIRECT_URI"),
            "version": _env("GSN_SOCIAL_LINKEDIN_VERSION"),
            "authorize_url": "https://www.linkedin.com/oauth/v2/authorization",
            "token_url": "https://www.linkedin.com/oauth/v2/accessToken",
        }
    raise ValueError("Unsupported social provider")


def provider_status(provider: str) -> dict[str, Any]:
    if provider not in PROVIDERS:
        raise ValueError("Unsupported social provider")
    config = _provider_config(provider)
    required = ("client_id", "client_secret", "config_id", "redirect_uri", "version") if provider == "facebook" else ("client_id", "client_secret", "redirect_uri", "version")
    missing = [name for name in required if not config[name]]
    return {
        "provider": provider,
        "configured": not missing and bool(_env("GSN_SOCIAL_TOKEN_ENCRYPTION_KEY")),
        "missing": missing + ([] if _env("GSN_SOCIAL_TOKEN_ENCRYPTION_KEY") else ["token_encryption_key"]),
        "automatic_publication_default": False,
    }


def _require_configured(provider: str) -> dict[str, str]:
    config = _provider_config(provider)
    required = ("client_id", "client_secret", "config_id", "redirect_uri", "version") if provider == "facebook" else ("client_id", "client_secret", "redirect_uri", "version")
    missing = [key for key in required if not config[key]]
    if missing:
        raise SocialProviderError(f"{provider} provider configuration is incomplete: {', '.join(missing)}")
    _fernet()
    return config


def _pkce_pair() -> tuple[str, str]:
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode("ascii")
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")
    return verifier, challenge


def begin_oauth(db: Session, *, user_id: int, provider: str) -> str:
    config = _require_configured(provider)
    state = secrets.token_urlsafe(48)
    verifier, challenge = _pkce_pair()
    row = SocialOAuthSession(
        state=state,
        user_id=user_id,
        provider=provider,
        code_verifier_encrypted=encrypt_secret(verifier) if provider == "linkedin" else None,
        expires_at=_now() + SESSION_TTL,
    )
    db.add(row)
    db.commit()
    scope = " ".join(LINKEDIN_SCOPES if provider == "linkedin" else FACEBOOK_SCOPES)
    params = {
        "client_id": config["client_id"],
        "redirect_uri": config["redirect_uri"],
        "state": state,
        "scope": scope,
        "response_type": "code",
    }
    if provider == "linkedin":
        params.update({"code_challenge": challenge, "code_challenge_method": "S256"})
    else:
        params["config_id"] = config["config_id"]
    return f"{config['authorize_url']}?{urlencode(params)}"


def _oauth_session(db: Session, *, provider: str, state: str) -> SocialOAuthSession:
    row = (
        db.query(SocialOAuthSession)
        .filter(SocialOAuthSession.provider == provider, SocialOAuthSession.state == state)
        .first()
    )
    if row is None or row.used_at is not None or row.expires_at <= _now():
        raise SocialProviderError("OAuth state is invalid or expired")
    return row


def _provider_error(response: httpx.Response, provider: str) -> SocialProviderError:
    request_id = response.headers.get("x-fb-trace-id") or response.headers.get("x-restli-id")
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    error = payload.get("error") if isinstance(payload, dict) else None
    message = error.get("message") if isinstance(error, dict) else None
    message = message or (payload.get("message") if isinstance(payload, dict) else None) or f"{provider} returned HTTP {response.status_code}"
    return SocialProviderError(str(message)[:500], retryable=response.status_code >= 500, provider_request_id=request_id)


def _request(client: httpx.Client, method: str, url: str, *, provider: str, **kwargs: Any) -> httpx.Response:
    try:
        response = client.request(method, url, timeout=20, **kwargs)
    except httpx.HTTPError as exc:
        raise SocialProviderError(f"{provider} request failed", retryable=True) from exc
    if response.status_code >= 400:
        raise _provider_error(response, provider)
    return response


def _exchange_code(provider: str, code: str, *, code_verifier: str | None) -> dict[str, Any]:
    config = _require_configured(provider)
    payload = {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": config["client_id"],
        "client_secret": config["client_secret"],
        "redirect_uri": config["redirect_uri"],
    }
    if provider == "linkedin":
        payload["code_verifier"] = code_verifier or ""
    with httpx.Client() as client:
        response = _request(
            client,
            "GET" if provider == "facebook" else "POST",
            config["token_url"],
            provider=provider,
            params=payload if provider == "facebook" else None,
            data=payload if provider == "linkedin" else None,
        )
    data = response.json()
    if not data.get("access_token"):
        raise SocialProviderError(f"{provider} did not return an access token")
    return data


def complete_oauth(db: Session, *, provider: str, state: str, code: str) -> dict[str, Any]:
    session = _oauth_session(db, provider=provider, state=state)
    verifier = decrypt_secret(session.code_verifier_encrypted) if session.code_verifier_encrypted else None
    token_data = _exchange_code(provider, code, code_verifier=verifier)
    access_token = str(token_data["access_token"])
    expires_at = _now() + timedelta(seconds=int(token_data.get("expires_in") or 3600))
    candidates: list[dict[str, str]] = []
    candidate_tokens: dict[str, str] = {}
    with httpx.Client() as client:
        if provider == "facebook":
            config = _provider_config(provider)
            subject = _request(
                client,
                "GET",
                f"https://graph.facebook.com/{config['version']}/me",
                provider=provider,
                params={"fields": "id", "access_token": access_token},
            ).json().get("id")
            session.provider_subject = str(subject or "").strip() or None
            response = _request(
                client,
                "GET",
                f"https://graph.facebook.com/{config['version']}/me/accounts",
                provider=provider,
                params={"fields": "id,name,access_token,tasks", "access_token": access_token},
            )
            for item in response.json().get("data", []):
                page_id = str(item.get("id") or "").strip()
                page_token = str(item.get("access_token") or "").strip()
                if not page_id or not page_token:
                    continue
                candidates.append({"id": page_id, "name": str(item.get("name") or page_id), "kind": "facebook_page"})
                candidate_tokens[page_id] = page_token
        else:
            config = _provider_config(provider)
            response = _request(
                client,
                "GET",
                "https://api.linkedin.com/rest/organizationAcls",
                provider=provider,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Linkedin-Version": config["version"],
                    "X-Restli-Protocol-Version": "2.0.0",
                },
                params={"q": "roleAssignee", "role": "ADMINISTRATOR"},
            )
            for item in response.json().get("elements", []):
                urn = str(item.get("organization") or "")
                destination_id = urn.rsplit(":", 1)[-1] if urn else ""
                if destination_id:
                    candidates.append({"id": destination_id, "name": destination_id, "kind": "linkedin_organization"})

    session.provider_token_encrypted = encrypt_secret(access_token)
    session.provider_refresh_token_encrypted = encrypt_secret(str(token_data["refresh_token"])) if token_data.get("refresh_token") else None
    session.token_expires_at = expires_at
    session.candidate_json = json.dumps({"candidates": candidates, "candidate_tokens": candidate_tokens}, separators=(",", ":"))
    db.commit()
    return {"session_id": session.id, "provider": provider, "candidates": candidates, "expires_at": expires_at.isoformat()}


def select_oauth_destination(db: Session, *, user_id: int, session_id: int, destination_id: str, destination_name: str | None) -> SocialPublicationConnection:
    session = db.query(SocialOAuthSession).filter(SocialOAuthSession.id == session_id, SocialOAuthSession.user_id == user_id).first()
    if session is None or session.used_at is not None or session.expires_at <= _now() or not session.provider_token_encrypted:
        raise SocialProviderError("OAuth session is invalid or expired")
    payload = json.loads(session.candidate_json or "{}")
    candidate = next((item for item in payload.get("candidates", []) if item.get("id") == destination_id), None)
    if candidate is None:
        raise SocialProviderError("Destination was not returned by the provider")
    access_token = payload.get("candidate_tokens", {}).get(destination_id) or decrypt_secret(session.provider_token_encrypted)
    existing = (
        db.query(SocialPublicationConnection)
        .filter(
            SocialPublicationConnection.user_id == user_id,
            SocialPublicationConnection.provider == session.provider,
            SocialPublicationConnection.destination_id == destination_id,
        )
        .first()
    )
    row = existing or SocialPublicationConnection(
        user_id=user_id,
        provider=session.provider,
        destination_kind=str(candidate["kind"]),
        destination_id=destination_id,
        destination_name=(destination_name or candidate.get("name") or destination_id)[:200],
        access_token_encrypted=encrypt_secret(access_token),
    )
    row.provider_subject = session.provider_subject
    row.access_token_encrypted = encrypt_secret(access_token)
    row.refresh_token_encrypted = session.provider_refresh_token_encrypted
    row.token_expires_at = session.token_expires_at
    row.scopes = " ".join(LINKEDIN_SCOPES if session.provider == "linkedin" else FACEBOOK_SCOPES)
    row.status = "connected"
    row.revoked_at = None
    row.updated_at = _now()
    db.add(row)
    session.used_at = _now()
    db.commit()
    db.refresh(row)
    return row


def revoke_connection(db: Session, *, user_id: int, connection_id: int) -> bool:
    row = db.query(SocialPublicationConnection).filter(SocialPublicationConnection.id == connection_id, SocialPublicationConnection.user_id == user_id).first()
    if row is None:
        return False
    row.status = "revoked"
    row.revoked_at = _now()
    row.updated_at = _now()
    db.commit()
    return True


def _provider_headers(provider: str, token: str) -> dict[str, str]:
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if provider == "linkedin":
        headers.update({"Linkedin-Version": _provider_config(provider)["version"], "X-Restli-Protocol-Version": "2.0.0"})
    return headers


def _verify_one(connection: SocialPublicationConnection, provider_post_id: str) -> dict[str, str | None]:
    token = decrypt_secret(connection.access_token_encrypted)
    provider = connection.provider
    with httpx.Client() as client:
        if provider == "facebook":
            config = _provider_config(provider)
            verify = _request(
                client,
                "GET",
                f"https://graph.facebook.com/{config['version']}/{provider_post_id}",
                provider=provider,
                params={"fields": "id,permalink_url", "access_token": token},
            ).json()
            return {
                "provider_post_id": provider_post_id,
                "provider_permalink": verify.get("permalink_url"),
                "provider_request_id": None,
            }

        _request(
            client,
            "GET",
            f"https://api.linkedin.com/rest/posts/{provider_post_id}",
            provider=provider,
            headers=_provider_headers(provider, token),
        )
        return {
            "provider_post_id": provider_post_id,
            "provider_permalink": None,
            "provider_request_id": provider_post_id,
        }


def _publish_one(connection: SocialPublicationConnection, publication: SocialPublication) -> dict[str, str | None]:
    token = decrypt_secret(connection.access_token_encrypted)
    provider = connection.provider
    with httpx.Client() as client:
        if provider == "facebook":
            config = _provider_config(provider)
            response = _request(
                client,
                "POST",
                f"https://graph.facebook.com/{config['version']}/{connection.destination_id}/feed",
                provider=provider,
                data={"message": publication.message, "link": publication.canonical_url, "access_token": token},
            )
            data = response.json()
            provider_id = str(data.get("id") or "").strip()
            if not provider_id:
                raise SocialProviderError("Facebook accepted no post identifier")
            try:
                verified = _verify_one(connection, provider_id)
            except SocialProviderError as exc:
                raise SocialProviderError(
                    "Facebook accepted the post but confirmation is pending",
                    retryable=exc.retryable,
                    provider_request_id=response.headers.get("x-fb-trace-id") or exc.provider_request_id,
                    provider_post_id=provider_id,
                ) from exc
            verified["provider_request_id"] = response.headers.get("x-fb-trace-id")
            return verified

        post_body = {
            "author": f"urn:li:organization:{connection.destination_id}",
            "commentary": publication.message,
            "visibility": "PUBLIC",
            "distribution": {"feedDistribution": "MAIN_FEED", "targetEntities": [], "thirdPartyDistributionChannels": []},
            "lifecycleState": "PUBLISHED",
            "content": {"article": {"source": publication.canonical_url, "title": publication.title}},
        }
        response = _request(
            client,
            "POST",
            "https://api.linkedin.com/rest/posts",
            provider=provider,
            headers=_provider_headers(provider, token),
            json=post_body,
        )
        provider_id = str(response.headers.get("x-restli-id") or "").strip()
        if not provider_id and response.content:
            provider_id = str(response.json().get("id") or "").strip()
        if not provider_id:
            raise SocialProviderError("LinkedIn accepted no post identifier")
        try:
            _verify_one(connection, provider_id)
        except SocialProviderError as exc:
            raise SocialProviderError(
                "LinkedIn accepted the post but confirmation is pending",
                retryable=exc.retryable,
                provider_request_id=response.headers.get("x-restli-id") or exc.provider_request_id,
                provider_post_id=provider_id,
            ) from exc
        return {"provider_post_id": provider_id, "provider_permalink": None, "provider_request_id": response.headers.get("x-restli-id")}


def _refresh_if_needed(db: Session, connection: SocialPublicationConnection) -> None:
    if not connection.token_expires_at or connection.token_expires_at > _now() + timedelta(minutes=2):
        return
    if not connection.refresh_token_encrypted:
        raise SocialProviderError("Provider token expired and no refresh token is stored")
    if connection.provider != "linkedin":
        raise SocialProviderError("Facebook Page token refresh must be re-authorised")
    config = _require_configured(connection.provider)
    refresh_token = decrypt_secret(connection.refresh_token_encrypted)
    with httpx.Client() as client:
        response = _request(
            client,
            "POST",
            config["token_url"],
            provider=connection.provider,
            data={"grant_type": "refresh_token", "refresh_token": refresh_token, "client_id": config["client_id"], "client_secret": config["client_secret"]},
        )
    data = response.json()
    connection.access_token_encrypted = encrypt_secret(str(data["access_token"]))
    if data.get("refresh_token"):
        connection.refresh_token_encrypted = encrypt_secret(str(data["refresh_token"]))
    connection.token_expires_at = _now() + timedelta(seconds=int(data.get("expires_in") or 3600))
    connection.updated_at = _now()
    db.commit()


def _reserve_community_credits(db: Session, publication: SocialPublication) -> SocialPublicationCreditReservation | None:
    community_ids = _unique_ids(json.loads(publication.community_ids_json or "[]"), field="community_ids")
    if not community_ids:
        raise SocialPublicationCreditError("Managed publishing requires at least one selected community")
    existing = (
        db.query(SocialPublicationCreditReservation)
        .filter(SocialPublicationCreditReservation.publication_id == int(publication.id))
        .first()
    )
    if existing is not None:
        return existing
    require_payment_operations_enabled()
    _eligible_community_rows(db, user_id=int(publication.user_id), community_ids=community_ids)
    account = (
        db.query(PipelineCreditAccount)
        .filter(PipelineCreditAccount.owner_type == "user")
        .filter(PipelineCreditAccount.owner_user_id == int(publication.user_id))
        .filter(PipelineCreditAccount.account_purpose == ACCOUNT_PURPOSE_CUSTOMER)
        .with_for_update()
        .first()
    )
    if account is None:
        account = get_or_create_pipeline_credit_account(
            db,
            owner_type="user",
            owner_user_id=int(publication.user_id),
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            currency="PC",
        )
        db.flush()
    credit_market = str(getattr(account, "pricing_region", None) or "global").strip().lower() or "global"
    tariff_unit = Decimal(str(publication.tariff_unit_credit_cost or "0.00")).quantize(Decimal("0.01"))
    if tariff_unit <= Decimal("0.00"):
        raise SocialPublicationCreditError("The publication has no valid consented tariff")
    charge_day = _charge_day(publication.requested_at, publication.timezone_name)
    charges: list[SocialPublicationCommunityCharge] = []
    for community_id in community_ids:
        existing_charge = (
            db.query(SocialPublicationCommunityCharge)
            .filter(SocialPublicationCommunityCharge.user_id == int(publication.user_id))
            .filter(SocialPublicationCommunityCharge.community_domain_id == int(community_id))
            .filter(SocialPublicationCommunityCharge.charge_day == charge_day)
            .first()
        )
        if existing_charge is None:
            charges.append(
                SocialPublicationCommunityCharge(
                    publication_id=int(publication.id),
                    user_id=int(publication.user_id),
                    community_domain_id=int(community_id),
                    charge_day=charge_day,
                    amount=tariff_unit,
                    credit_market=credit_market,
                    status="pending",
                    created_at=_now(),
                    updated_at=_now(),
                )
            )
        elif existing_charge.status == "released":
            existing_charge.publication_id = int(publication.id)
            existing_charge.status = "pending"
            existing_charge.updated_at = _now()
            charges.append(existing_charge)
    if not charges:
        return None
    amount = sum((Decimal(str(row.amount)) for row in charges), Decimal("0.00")).quantize(Decimal("0.01"))
    balance = Decimal(str(account.balance or "0.00")).quantize(Decimal("0.01"))
    reserved_balance = Decimal(str(getattr(account, "reserved_balance", "0.00") or "0.00")).quantize(Decimal("0.01"))
    if balance - reserved_balance < amount:
        raise SocialPublicationCreditError("insufficient Pipeline Credits for the selected communities")
    account.reserved_balance = (reserved_balance + amount).quantize(Decimal("0.01"))
    account.updated_at = _now()
    reservation = SocialPublicationCreditReservation(
        publication_id=int(publication.id),
        account_id=int(account.id),
        reserved_amount=amount,
        credit_market=credit_market,
        settled_amount=Decimal("0.00"),
        released_amount=Decimal("0.00"),
        status="reserved",
        idempotency_key=f"social-publication:{int(publication.id)}:community-reservation",
        created_at=_now(),
        updated_at=_now(),
    )
    db.add(reservation)
    db.flush()
    for charge in charges:
        charge.reservation_id = int(reservation.id)
        db.add(charge)
    db.flush()
    return reservation


def _settle_or_release_community_credits(
    db: Session,
    publication: SocialPublication,
    *,
    confirmed_community_ids: set[int],
    retryable_remaining: bool,
) -> None:
    reservation = (
        db.query(SocialPublicationCreditReservation)
        .filter(SocialPublicationCreditReservation.publication_id == int(publication.id))
        .with_for_update()
        .first()
    )
    if reservation is None or reservation.status != "reserved":
        return
    account = (
        db.query(PipelineCreditAccount)
        .filter(PipelineCreditAccount.id == int(reservation.account_id))
        .with_for_update()
        .first()
    )
    if account is None:
        raise SocialPublicationCreditError("Pipeline Credit reservation account is unavailable")
    charges = (
        db.query(SocialPublicationCommunityCharge)
        .filter(SocialPublicationCommunityCharge.reservation_id == int(reservation.id))
        .filter(SocialPublicationCommunityCharge.status == "pending")
        .order_by(SocialPublicationCommunityCharge.id.asc())
        .all()
    )
    if confirmed_community_ids:
        require_payment_operations_enabled()
        for charge in charges:
            if int(charge.community_domain_id) not in confirmed_community_ids:
                continue
            held_amount = Decimal(str(charge.amount)).quantize(Decimal("0.01"))
            account.reserved_balance = max(
                Decimal("0.00"),
                Decimal(str(account.reserved_balance or "0.00")) - held_amount,
            ).quantize(Decimal("0.01"))
            try:
                ledger = debit_pipeline_credits(
                    db,
                    amount=charge.amount,
                    account_id=int(reservation.account_id),
                    workflow_key=SOCIAL_PUBLICATION_WORKFLOW_KEY,
                    idempotency_key=(
                        f"social-publication:{int(publication.id)}:community:{int(charge.community_domain_id)}:{charge.charge_day.isoformat()}"
                    ),
                    reference_type="social_publication_community_day",
                    reference_id=f"{int(publication.id)}:{int(charge.community_domain_id)}:{charge.charge_day.isoformat()}",
                    note="GSN managed social promotion: confirmed community-day delivery",
                    created_by_user_id=int(publication.user_id),
                    meta={
                        "publication_id": int(publication.id),
                        "community_domain_id": int(charge.community_domain_id),
                        "charge_day": charge.charge_day.isoformat(),
                        "tariff_version": int(publication.tariff_version or 0),
                    },
                    commit=False,
                    account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
                    credit_market=str(charge.credit_market or reservation.credit_market or "global"),
                )
            except Exception:
                account.reserved_balance = (Decimal(str(account.reserved_balance or "0.00")) + held_amount).quantize(Decimal("0.01"))
                raise
            charge.status = "settled"
            charge.ledger_entry_id = int(ledger.id)
            charge.confirmed_delivery_at = _now()
            charge.updated_at = _now()
            reservation.settled_amount = (
                Decimal(str(reservation.settled_amount or "0.00")) + Decimal(str(charge.amount))
            ).quantize(Decimal("0.01"))
        remaining = [charge for charge in charges if charge.status == "pending"]
        if not retryable_remaining:
            released_now = sum((Decimal(str(charge.amount)) for charge in remaining), Decimal("0.00")).quantize(Decimal("0.01"))
            for charge in remaining:
                charge.status = "released"
                charge.updated_at = _now()
            account.reserved_balance = max(
                Decimal("0.00"),
                Decimal(str(account.reserved_balance or "0.00")) - released_now,
            ).quantize(Decimal("0.01"))
            remaining = []
        reservation.released_amount = Decimal("0.00")
        if remaining:
            reservation.status = "reserved"
        else:
            reservation.released_amount = (
                Decimal(str(reservation.reserved_amount)) - Decimal(str(reservation.settled_amount))
            ).quantize(Decimal("0.01"))
            reservation.status = "settled"
            reservation.settled_at = _now()
        reservation.updated_at = _now()
        db.flush()
        return
    if retryable_remaining:
        return
    release_amount = sum((Decimal(str(charge.amount)) for charge in charges), Decimal("0.00")).quantize(Decimal("0.01"))
    for charge in charges:
        charge.status = "released"
        charge.updated_at = _now()
    reservation.released_amount = (
        Decimal(str(reservation.reserved_amount)) - Decimal(str(reservation.settled_amount))
    ).quantize(Decimal("0.01"))
    reservation.status = "released"
    reservation.released_at = _now()
    reservation.updated_at = _now()
    account.reserved_balance = max(
        Decimal("0.00"),
        Decimal(str(account.reserved_balance or "0.00")) - release_amount,
    ).quantize(Decimal("0.01"))
    db.flush()


def create_publication(
    db: Session,
    *,
    user_id: int,
    source_reference: str,
    canonical_url: str,
    title: str,
    message: str,
    connection_ids: list[int],
    idempotency_key: str,
    source_type: str = "public_shop",
    community_ids: list[int] | None = None,
    timezone_name: str = "UTC",
    tariff_version: int | None = None,
    tariff_unit_credit_cost: Decimal | None = None,
    consent_quote_id: int | None = None,
    consent_snapshot_json: str | None = None,
    consented_at: datetime | None = None,
) -> SocialPublication:
    existing = db.query(SocialPublication).filter(SocialPublication.idempotency_key == idempotency_key).first()
    if existing is not None:
        return existing
    connections = (
        db.query(SocialPublicationConnection)
        .filter(SocialPublicationConnection.user_id == user_id, SocialPublicationConnection.id.in_(connection_ids), SocialPublicationConnection.status == "connected")
        .all()
    )
    if len(connections) != len(set(connection_ids)) or not connections:
        raise ValueError("All selected destinations must be active connections owned by this merchant")
    safe_communities = _unique_ids(community_ids or [], field="community_ids")
    if not safe_communities:
        raise ValueError("Managed publishing requires at least one selected community")
    _eligible_community_rows(db, user_id=int(user_id), community_ids=safe_communities)
    _timezone(timezone_name)
    if tariff_version is None or tariff_unit_credit_cost is None or not consent_snapshot_json:
        raise ValueError("Community publishing requires a versioned quote and immutable consent snapshot")
    consent_context = json.loads(consent_snapshot_json)
    if sorted(int(item) for item in consent_context.get("community_ids") or []) != sorted(safe_communities):
        raise ValueError("The consented communities do not match the publication")
    if Decimal(str(consent_context.get("tariff_unit_credit_cost") or "0.00")).quantize(Decimal("0.01")) != Decimal(str(tariff_unit_credit_cost)).quantize(Decimal("0.01")):
        raise ValueError("The consented tariff does not match the publication")
    publication = SocialPublication(
        user_id=user_id,
        idempotency_key=idempotency_key,
        source_type=source_type[:40],
        source_reference=source_reference,
        canonical_url=canonical_url,
        title=title[:200],
        message=message,
        community_ids_json=json.dumps(sorted(safe_communities)),
        timezone_name=str(timezone_name or "UTC"),
        tariff_version=tariff_version,
        tariff_unit_credit_cost=tariff_unit_credit_cost,
        consent_quote_id=consent_quote_id,
        consent_snapshot_json=consent_snapshot_json,
        consented_at=consented_at,
    )
    db.add(publication)
    db.flush()
    for connection in connections:
        attempt = SocialPublicationAttempt(publication_id=publication.id, connection_id=connection.id)
        db.add(attempt)
        db.flush()
        for community_id in safe_communities:
            db.add(
                SocialPublicationCommunityRoute(
                    publication_id=int(publication.id),
                    attempt_id=int(attempt.id),
                    connection_id=int(connection.id),
                    community_domain_id=int(community_id),
                    route_status="authorised",
                    created_at=_now(),
                    updated_at=_now(),
                )
            )
    db.commit()
    db.refresh(publication)
    return publication


def _charge_publication(db: Session, publication: SocialPublication, destination_count: int) -> None:
    amount = social_publication_credit_cost(destination_count)
    try:
        require_payment_operations_enabled()
        debit_pipeline_credits(
            db,
            amount=amount,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            owner_type="user",
            owner_user_id=int(publication.user_id),
            workflow_key=SOCIAL_PUBLICATION_WORKFLOW_KEY,
            idempotency_key=f"social-publication:{int(publication.id)}:charge",
            reference_type="social_publication",
            reference_id=str(int(publication.id)),
            note="GSN full Shop page publication: one Pipeline Credit per selected destination",
            created_by_user_id=int(publication.user_id),
            meta={
                "publication_id": int(publication.id),
                "destination_count": int(destination_count),
                "credit_per_destination": f"{SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION:.2f}",
            },
            commit=True,
            credit_market="global",
        )
    except (PaymentOperationsSuspended, InsufficientPipelineCreditError, PipelineCreditError) as exc:
        raise SocialPublicationCreditError(str(exc)) from exc


def _persist_attempt_delivery_evidence(
    db: Session,
    publication: SocialPublication,
    attempt: SocialPublicationAttempt,
    result: dict[str, Any],
    *,
    provider_confirmed: bool,
) -> set[int]:
    provider_post_id = str(result.get("provider_post_id") or "").strip() or None
    provider_request_id = str(result.get("provider_request_id") or "").strip() or None
    evidence = result.get("community_delivery_evidence") or []
    if isinstance(evidence, dict):
        evidence = [evidence]
    confirmed: set[int] = set()
    routes = db.query(SocialPublicationCommunityRoute).filter(
        SocialPublicationCommunityRoute.attempt_id == int(attempt.id),
        SocialPublicationCommunityRoute.publication_id == int(publication.id),
    ).all()
    routes_by_community = {int(route.community_domain_id): route for route in routes}
    for item in evidence:
        if not isinstance(item, dict):
            continue
        try:
            community_id = int(item.get("community_id"))
            connection_id = int(item.get("connection_id"))
        except (TypeError, ValueError):
            continue
        item_post_id = str(item.get("provider_post_id") or "").strip()
        item_request_id = str(item.get("provider_request_id") or "").strip()
        route = routes_by_community.get(community_id)
        if (
            route is None
            or connection_id != int(attempt.connection_id)
            or not provider_post_id
            or item_post_id != provider_post_id
            or (provider_request_id and item_request_id != provider_request_id)
        ):
            continue
        route.route_status = "community_delivery_confirmed"
        route.provider_post_id = provider_post_id
        route.provider_request_id = provider_request_id
        route.provider_evidence_json = json.dumps(item, sort_keys=True, separators=(",", ":"))
        route.confirmed_at = _now()
        route.updated_at = _now()
        confirmed.add(community_id)
    if provider_confirmed:
        for route in routes:
            if int(route.community_domain_id) not in confirmed and route.route_status == "authorised":
                route.route_status = "provider_post_confirmed"
                route.provider_post_id = provider_post_id
                route.provider_request_id = provider_request_id
                route.provider_evidence_json = json.dumps(
                    {"provider_post_id": provider_post_id, "provider_request_id": provider_request_id},
                    sort_keys=True,
                    separators=(",", ":"),
                )
                route.updated_at = _now()
        selected_community_count = len(json.loads(publication.community_ids_json or "[]"))
        attempt.delivery_status = (
            "community_delivery_confirmed"
            if len(confirmed) >= selected_community_count
            else "partial" if confirmed else "provider_post_confirmed"
        )
    else:
        attempt.delivery_status = "failed"
        for route in routes:
            if route.route_status == "authorised":
                route.route_status = "failed"
                route.updated_at = _now()
    attempt.provider_evidence_json = json.dumps(
        {"provider_post_id": provider_post_id, "provider_request_id": provider_request_id, "community_delivery_evidence": evidence},
        sort_keys=True,
        separators=(",", ":"),
    )
    attempt.community_delivery_confirmed_ids_json = json.dumps(sorted(confirmed))
    return confirmed


def execute_publication(db: Session, publication: SocialPublication) -> SocialPublication:
    attempts = db.query(SocialPublicationAttempt).filter(SocialPublicationAttempt.publication_id == publication.id).all()
    pending_attempts = [attempt for attempt in attempts if attempt.status != "confirmed"]
    community_aware = bool(json.loads(publication.community_ids_json or "[]"))
    if pending_attempts:
        try:
            if community_aware:
                _reserve_community_credits(db, publication)
                db.flush()
            elif publication.consent_snapshot_json is None:
                # Existing pre-SOC-01 rows remain readable and retryable for history
                # compatibility. New managed requests cannot enter this path because
                # create_publication requires a community-scoped consent snapshot.
                _charge_publication(db, publication, len(attempts))
            else:
                raise SocialPublicationCreditError(
                    "Managed publishing requires a community-scoped quote before retrying"
                )
        except (SocialPublicationCreditError, PaymentOperationsSuspended, InsufficientPipelineCreditError, PipelineCreditError) as exc:
            db.rollback()
            for attempt in pending_attempts:
                attempt.status = "blocked_credit"
                attempt.last_error = str(exc)[:500]
                attempt.updated_at = _now()
            publication.status = "blocked_credit"
            db.commit()
            db.refresh(publication)
            return publication
        for attempt in pending_attempts:
            if attempt.status == "blocked_credit":
                attempt.status = "queued"
    for attempt in attempts:
        if attempt.status == "confirmed":
            continue
        connection = db.query(SocialPublicationConnection).filter(SocialPublicationConnection.id == attempt.connection_id).first()
        if connection is None or connection.status != "connected":
            attempt.status = "failed"
            attempt.last_error = "Destination is disconnected"
            continue
        attempt.attempt_count += 1
        attempt.requested_at = _now()
        try:
            _refresh_if_needed(db, connection)
            result = (
                _verify_one(connection, attempt.provider_post_id)
                if attempt.provider_post_id
                else _publish_one(connection, publication)
            )
            attempt.provider_post_id = result["provider_post_id"]
            attempt.provider_permalink = result["provider_permalink"]
            attempt.provider_request_id = result["provider_request_id"]
            attempt.status = "confirmed"
            attempt.confirmed_at = _now()
            attempt.last_error = None
            _persist_attempt_delivery_evidence(db, publication, attempt, result, provider_confirmed=True)
        except SocialProviderError as exc:
            attempt.status = "retryable" if exc.retryable and attempt.attempt_count < MAX_RETRY_ATTEMPTS else "failed"
            attempt.last_error = str(exc)[:500]
            attempt.provider_request_id = exc.provider_request_id
            if exc.provider_post_id:
                attempt.provider_post_id = exc.provider_post_id
            _persist_attempt_delivery_evidence(
                db,
                publication,
                attempt,
                {"provider_post_id": exc.provider_post_id, "provider_request_id": exc.provider_request_id},
                provider_confirmed=False,
            )
        attempt.updated_at = _now()
        db.commit()
    statuses = [attempt.status for attempt in attempts]
    if statuses and all(status == "confirmed" for status in statuses):
        publication.status = "confirmed"
        publication.completed_at = _now()
    elif any(status == "confirmed" for status in statuses):
        publication.status = "partial"
    elif any(status == "retryable" for status in statuses):
        publication.status = "retryable"
    else:
        publication.status = "failed"
    if community_aware:
        confirmed_community_ids: set[int] = set()
        routes = db.query(SocialPublicationCommunityRoute).filter(
            SocialPublicationCommunityRoute.publication_id == int(publication.id),
            SocialPublicationCommunityRoute.route_status == "community_delivery_confirmed",
        ).all()
        confirmed_community_ids.update(int(route.community_domain_id) for route in routes)
        try:
            _settle_or_release_community_credits(
                db,
                publication,
                confirmed_community_ids=confirmed_community_ids,
                retryable_remaining=any(status == "retryable" for status in statuses),
            )
        except (PaymentOperationsSuspended, InsufficientPipelineCreditError, PipelineCreditError) as exc:
            publication.status = "blocked_credit"
            for attempt in attempts:
                if attempt.status == "confirmed":
                    continue
                attempt.last_error = str(exc)[:500]
    db.commit()
    db.refresh(publication)
    return publication


def create_schedule(
    db: Session,
    *,
    user_id: int,
    frequency_minutes: int,
    connection_ids: list[int],
    next_run_at: datetime,
    source_reference: str,
    canonical_url: str,
    title: str,
    message: str,
    enabled: bool = False,
    community_ids: list[int] | None = None,
    timezone_name: str = "UTC",
    commitment_days: int = 1,
    run_until_paused: bool = False,
    tariff_version: int | None = None,
    tariff_unit_credit_cost: Decimal | None = None,
    consent_quote_id: int | None = None,
    consent_snapshot_json: str | None = None,
    consented_at: datetime | None = None,
) -> SocialPublicationSchedule:
    if frequency_minutes < 60 or frequency_minutes > 10080:
        raise ValueError("frequency_minutes must be between 60 and 10080")
    safe_connections = _unique_ids(connection_ids, field="connection_ids")
    safe_communities = _unique_ids(community_ids or [], field="community_ids")
    connections = db.query(SocialPublicationConnection).filter(SocialPublicationConnection.user_id == user_id, SocialPublicationConnection.id.in_(safe_connections), SocialPublicationConnection.status == "connected").all()
    if len(connections) != len(safe_connections) or not connections:
        raise ValueError("All scheduled destinations must be active connections owned by this merchant")
    if not safe_communities:
        raise ValueError("Managed scheduling requires at least one selected community")
    _eligible_community_rows(db, user_id=int(user_id), community_ids=safe_communities)
    zone = _timezone(timezone_name)
    if tariff_version is None or tariff_unit_credit_cost is None or not consent_snapshot_json:
        raise ValueError("Community scheduling requires a versioned quote and immutable consent snapshot")
    if int(commitment_days) < 1 or int(commitment_days) > 365:
        raise ValueError("commitment_days must be between 1 and 365")
    consent_context = json.loads(consent_snapshot_json)
    if sorted(int(item) for item in consent_context.get("community_ids") or []) != safe_communities:
        raise ValueError("The selected communities changed; renewed consent is required")
    if sorted(int(item) for item in consent_context.get("connection_ids") or []) != safe_connections:
        raise ValueError("The selected destinations changed; renewed consent is required")
    if str(consent_context.get("timezone_name") or "UTC") != str(timezone_name or "UTC"):
        raise ValueError("The schedule timezone changed; renewed consent is required")
    if int(consent_context.get("commitment_days") or 1) != int(commitment_days):
        raise ValueError("The commitment changed; renewed consent is required")
    if bool(consent_context.get("run_until_paused")) != bool(run_until_paused):
        raise ValueError("The recurring approval mode changed; renewed consent is required")
    local_start = (next_run_at if next_run_at.tzinfo is not None else next_run_at.replace(tzinfo=timezone.utc)).astimezone(zone).date()
    local_end = None if run_until_paused else local_start + timedelta(days=int(commitment_days) - 1)
    row = SocialPublicationSchedule(
        user_id=user_id,
        frequency_minutes=frequency_minutes,
        connection_ids_json=json.dumps(safe_connections),
        community_ids_json=json.dumps(sorted(safe_communities)),
        timezone_name=str(timezone_name or "UTC"),
        commitment_days=int(commitment_days),
        commitment_start_date=local_start,
        commitment_end_date=local_end,
        run_until_paused=bool(run_until_paused),
        daily_credit_limit=(Decimal(str(tariff_unit_credit_cost)) * len(safe_communities)).quantize(Decimal("0.01")),
        tariff_version=tariff_version,
        tariff_unit_credit_cost=tariff_unit_credit_cost,
        consent_quote_id=consent_quote_id,
        consent_snapshot_json=consent_snapshot_json,
        consented_at=consented_at,
        pricing_status="active" if safe_communities else "legacy_paused",
        source_reference=source_reference,
        canonical_url=canonical_url,
        title=title[:200],
        message=message,
        next_run_at=next_run_at,
        enabled=bool(enabled and safe_communities),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def schedule_source_descriptor(source_reference: str) -> dict[str, str | None]:
    reference = str(source_reference or "").strip()
    source_type, separator, source_id = reference.partition(":")
    if not separator or source_type not in {"public-shop", "shop-diary", "demand-box"}:
        source_type, source_id = "public-shop", None
    return {
        "source_type": {"public-shop": "public_shop", "shop-diary": "shop_diary", "demand-box": "demand_box"}[source_type],
        "source_id": source_id if source_type in {"shop-diary", "demand-box"} else None,
    }


def _scheduled_source_is_eligible(db: Session, schedule: SocialPublicationSchedule) -> bool:
    descriptor = schedule_source_descriptor(schedule.source_reference)
    source_type = descriptor["source_type"]
    source_id = descriptor["source_id"]
    if source_type == "public_shop":
        return db.query(MarketplaceShop).filter(
            MarketplaceShop.owner_user_id == int(schedule.user_id),
            MarketplaceShop.is_active.is_(True),
        ).first() is not None
    if not source_id or not str(source_id).isdigit():
        return False
    if source_type == "demand_box":
        demand = db.query(MarketplaceRequest).filter(
            MarketplaceRequest.id == int(source_id),
            MarketplaceRequest.user_id == int(schedule.user_id),
            MarketplaceRequest.status == "open",
        ).first()
        if demand is None:
            return False
        expires_at = demand.expires_at
        if expires_at is not None:
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at <= _now():
                return False
        return (
            str(demand.conversation_kind or "demand") != "general_chat"
            and str(demand.visibility_scope or "") == "public"
            and "[GSN_VISIBILITY_SCOPE:protected_target]" not in str(demand.description or "")
            and bool(demand.external_publication_authorized)
        )
    entry = db.query(ShopDiaryEntry).filter(
        ShopDiaryEntry.id == int(source_id),
        ShopDiaryEntry.owner_user_id == int(schedule.user_id),
        ShopDiaryEntry.is_public.is_(True),
        ShopDiaryEntry.is_active.is_(True),
        ShopDiaryEntry.evidence_class != "gsn_insight",
    ).first()
    if entry is None:
        return False
    occurred_at = entry.occurred_at
    if occurred_at.tzinfo is None:
        occurred_at = occurred_at.replace(tzinfo=timezone.utc)
    return occurred_at >= _now() - timedelta(hours=SHOP_DIARY_PUBLIC_LIVE_HOURS)


def dispatch_due_social_publications_once(db: Session, *, limit: int = 10) -> int:
    now = _now()
    schedules = (
        db.query(SocialPublicationSchedule)
        .filter(SocialPublicationSchedule.enabled.is_(True))
        .filter(SocialPublicationSchedule.pricing_status == "active")
        .filter(SocialPublicationSchedule.next_run_at <= now)
        .order_by(SocialPublicationSchedule.next_run_at.asc())
        .with_for_update(skip_locked=True)
        .limit(limit)
        .all()
    )
    processed = 0
    for schedule in schedules:
        community_ids = _unique_ids(json.loads(schedule.community_ids_json or "[]"), field="community_ids")
        if not community_ids:
            schedule.enabled = False
            schedule.pricing_status = "legacy_paused"
            schedule.updated_at = now
            db.commit()
            continue
        schedule_zone = _timezone(schedule.timezone_name)
        local_service_date = (
            (schedule.next_run_at if schedule.next_run_at.tzinfo is not None else schedule.next_run_at.replace(tzinfo=timezone.utc))
            .astimezone(schedule_zone)
            .date()
        )
        if not bool(schedule.run_until_paused) and schedule.commitment_end_date is not None and local_service_date > schedule.commitment_end_date:
            schedule.enabled = False
            schedule.pricing_status = "completed"
            schedule.updated_at = now
            db.commit()
            continue
        service = active_service_version(db, service_code=SOCIAL_PUBLICATION_SERVICE_CODE, region_code="global")
        if service is None or int(service.version) != int(schedule.tariff_version or 0) or Decimal(str(service.credit_cost)).quantize(Decimal("0.01")) != Decimal(str(schedule.tariff_unit_credit_cost or "0.00")).quantize(Decimal("0.01")):
            schedule.enabled = False
            schedule.pricing_status = "requires_reconsent"
            schedule.updated_at = now
            db.commit()
            continue
        if not _scheduled_source_is_eligible(db, schedule):
            schedule.last_run_at = now
            schedule.next_run_at = now + timedelta(minutes=schedule.frequency_minutes)
            schedule.updated_at = now
            db.commit()
            continue
        connection_ids = _unique_ids(json.loads(schedule.connection_ids_json), field="connection_ids")
        descriptor = schedule_source_descriptor(schedule.source_reference)
        scheduled_run_at = schedule.next_run_at
        publication = create_publication(
            db,
            user_id=schedule.user_id,
            source_reference=schedule.source_reference,
            canonical_url=schedule.canonical_url,
            title=schedule.title,
            message=schedule.message,
            connection_ids=connection_ids,
            idempotency_key=f"schedule:{schedule.id}:{schedule.next_run_at.isoformat()}",
            source_type=str(descriptor["source_type"] or "public_shop"),
            community_ids=community_ids,
            timezone_name=schedule.timezone_name,
            tariff_version=int(schedule.tariff_version),
            tariff_unit_credit_cost=Decimal(str(schedule.tariff_unit_credit_cost)),
            consent_quote_id=schedule.consent_quote_id,
            consent_snapshot_json=schedule.consent_snapshot_json,
            consented_at=schedule.consented_at,
        )
        execute_publication(db, publication)
        schedule.last_run_at = now
        next_run_at = scheduled_run_at + timedelta(minutes=schedule.frequency_minutes)
        if not bool(schedule.run_until_paused) and schedule.commitment_end_date is not None:
            next_local_date = (
                (next_run_at if next_run_at.tzinfo is not None else next_run_at.replace(tzinfo=timezone.utc))
                .astimezone(schedule_zone)
                .date()
            )
            if next_local_date > schedule.commitment_end_date:
                schedule.enabled = False
                schedule.pricing_status = "completed"
        schedule.next_run_at = next_run_at
        schedule.updated_at = now
        db.commit()
        processed += 1
    return processed


def parse_meta_signed_request(signed_request: str) -> dict[str, Any]:
    raw = str(signed_request or "").strip()
    if "." not in raw:
        raise SocialProviderError("Meta signed request is malformed")
    signature_text, payload_text = raw.split(".", 1)
    try:
        signature = base64.urlsafe_b64decode(signature_text + "=" * (-len(signature_text) % 4))
        payload_bytes = base64.urlsafe_b64decode(payload_text + "=" * (-len(payload_text) % 4))
        payload = json.loads(payload_bytes.decode("utf-8"))
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise SocialProviderError("Meta signed request is invalid") from exc
    config = _provider_config("facebook")
    secret = config.get("client_secret") or ""
    if not secret or not hmac.compare_digest(
        signature,
        hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).digest(),
    ):
        raise SocialProviderError("Meta signed request signature is invalid")
    if str(payload.get("algorithm") or "").upper() not in {"", "HMAC-SHA256"}:
        raise SocialProviderError("Meta signed request algorithm is unsupported")
    subject = str(payload.get("user_id") or "").strip()
    if not subject:
        raise SocialProviderError("Meta signed request has no user identifier")
    return {"user_id": subject}


def purge_facebook_user_data(db: Session, *, provider_subject: str) -> dict[str, int]:
    subject = str(provider_subject or "").strip()
    if not subject:
        raise ValueError("A Meta user identifier is required")
    connection_rows = (
        db.query(SocialPublicationConnection.user_id)
        .filter(
            SocialPublicationConnection.provider == "facebook",
            SocialPublicationConnection.provider_subject == subject,
        )
        .all()
    )
    session_rows = (
        db.query(SocialOAuthSession.user_id)
        .filter(
            SocialOAuthSession.provider == "facebook",
            SocialOAuthSession.provider_subject == subject,
        )
        .all()
    )
    user_ids = {int(user_id) for (user_id,) in [*connection_rows, *session_rows] if user_id}
    if not user_ids:
        return {"users": 0, "connections": 0, "oauth_sessions": 0, "publications": 0, "schedules": 0}

    publication_ids = [
        int(publication_id)
        for (publication_id,) in db.query(SocialPublication.id)
        .filter(SocialPublication.user_id.in_(user_ids))
        .all()
    ]
    if publication_ids:
        db.query(SocialPublicationAttempt).filter(
            SocialPublicationAttempt.publication_id.in_(publication_ids)
        ).delete(synchronize_session=False)
    publications = db.query(SocialPublication).filter(
        SocialPublication.user_id.in_(user_ids)
    ).delete(synchronize_session=False)
    schedules = db.query(SocialPublicationSchedule).filter(
        SocialPublicationSchedule.user_id.in_(user_ids)
    ).delete(synchronize_session=False)
    connections = db.query(SocialPublicationConnection).filter(
        SocialPublicationConnection.user_id.in_(user_ids)
    ).delete(synchronize_session=False)
    sessions = db.query(SocialOAuthSession).filter(
        SocialOAuthSession.user_id.in_(user_ids)
    ).delete(synchronize_session=False)
    db.commit()
    return {
        "users": len(user_ids),
        "connections": int(connections),
        "oauth_sessions": int(sessions),
        "publications": int(publications),
        "schedules": int(schedules),
    }


def record_data_deletion_request(
    db: Session,
    *,
    provider: str,
    provider_subject: str,
) -> SocialDataDeletionRequest:
    subject_digest = hashlib.sha256(provider_subject.encode("utf-8")).hexdigest()
    row = SocialDataDeletionRequest(
        confirmation_code=f"gsn_{secrets.token_urlsafe(36)}",
        provider=provider,
        provider_subject_digest=subject_digest,
        status="completed",
        completed_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row
