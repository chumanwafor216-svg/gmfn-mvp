from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Optional
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from app.db.models import MarketplaceRequest, MarketplaceShop, ShopDiaryEntry
from app.db.social_publication_models import (
    SocialOAuthSession,
    SocialPublication,
    SocialPublicationAttempt,
    SocialPublicationConnection,
    SocialPublicationSchedule,
    SocialDataDeletionRequest,
)
from app.services.payment_operations_policy import PaymentOperationsSuspended, require_payment_operations_enabled
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    InsufficientPipelineCreditError,
    PipelineCreditError,
    debit_pipeline_credits,
)


PROVIDERS = ("facebook", "linkedin")
FACEBOOK_SCOPES = ("pages_show_list", "pages_manage_posts", "pages_read_engagement")
LINKEDIN_SCOPES = ("openid", "profile", "r_organization_admin", "r_organization_social", "w_organization_social")
SESSION_TTL = timedelta(minutes=10)
MAX_RETRY_ATTEMPTS = 3
SHOP_DIARY_PUBLIC_LIVE_HOURS = 24
SOCIAL_PUBLICATION_CREDIT_PER_DESTINATION = Decimal("1.00")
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


def create_publication(db: Session, *, user_id: int, source_reference: str, canonical_url: str, title: str, message: str, connection_ids: list[int], idempotency_key: str, source_type: str = "public_shop") -> SocialPublication:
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
    publication = SocialPublication(user_id=user_id, idempotency_key=idempotency_key, source_type=source_type[:40], source_reference=source_reference, canonical_url=canonical_url, title=title[:200], message=message)
    db.add(publication)
    db.flush()
    for connection in connections:
        db.add(SocialPublicationAttempt(publication_id=publication.id, connection_id=connection.id))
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


def execute_publication(db: Session, publication: SocialPublication) -> SocialPublication:
    attempts = db.query(SocialPublicationAttempt).filter(SocialPublicationAttempt.publication_id == publication.id).all()
    pending_attempts = [attempt for attempt in attempts if attempt.status != "confirmed"]
    if pending_attempts:
        try:
            _charge_publication(db, publication, len(attempts))
        except SocialPublicationCreditError as exc:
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
        except SocialProviderError as exc:
            attempt.status = "retryable" if exc.retryable and attempt.attempt_count < MAX_RETRY_ATTEMPTS else "failed"
            attempt.last_error = str(exc)[:500]
            attempt.provider_request_id = exc.provider_request_id
            if exc.provider_post_id:
                attempt.provider_post_id = exc.provider_post_id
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
    db.commit()
    db.refresh(publication)
    return publication


def create_schedule(db: Session, *, user_id: int, frequency_minutes: int, connection_ids: list[int], next_run_at: datetime, source_reference: str, canonical_url: str, title: str, message: str, enabled: bool = False) -> SocialPublicationSchedule:
    if frequency_minutes < 60 or frequency_minutes > 10080:
        raise ValueError("frequency_minutes must be between 60 and 10080")
    connections = db.query(SocialPublicationConnection).filter(SocialPublicationConnection.user_id == user_id, SocialPublicationConnection.id.in_(connection_ids), SocialPublicationConnection.status == "connected").all()
    if len(connections) != len(set(connection_ids)) or not connections:
        raise ValueError("All scheduled destinations must be active connections owned by this merchant")
    row = SocialPublicationSchedule(user_id=user_id, frequency_minutes=frequency_minutes, connection_ids_json=json.dumps(sorted(set(connection_ids))), source_reference=source_reference, canonical_url=canonical_url, title=title[:200], message=message, next_run_at=next_run_at, enabled=enabled)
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
    schedules = db.query(SocialPublicationSchedule).filter(SocialPublicationSchedule.enabled.is_(True), SocialPublicationSchedule.next_run_at <= now).order_by(SocialPublicationSchedule.next_run_at.asc()).limit(limit).all()
    processed = 0
    for schedule in schedules:
        if not _scheduled_source_is_eligible(db, schedule):
            schedule.last_run_at = now
            schedule.next_run_at = now + timedelta(minutes=schedule.frequency_minutes)
            schedule.updated_at = now
            db.commit()
            continue
        connection_ids = [int(item) for item in json.loads(schedule.connection_ids_json)]
        publication = create_publication(db, user_id=schedule.user_id, source_reference=schedule.source_reference, canonical_url=schedule.canonical_url, title=schedule.title, message=schedule.message, connection_ids=connection_ids, idempotency_key=f"schedule:{schedule.id}:{schedule.next_run_at.isoformat()}")
        execute_publication(db, publication)
        schedule.last_run_at = now
        schedule.next_run_at = now + timedelta(minutes=schedule.frequency_minutes)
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
