import base64
import hashlib
import hmac
import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.routes.share_preview import _demand_share_payload
from app.db.models import MarketplaceRequest, User
from app.services.demand_box_access_service import (
    VISIBILITY_SCOPE_PUBLIC,
    is_protected_target_request,
    request_visibility_scope,
)
from app.services.social_publication_service import (
    SocialProviderError,
    parse_meta_signed_request,
)


class _Query:
    def __init__(self, row):
        self.row = row

    def filter(self, *args, **kwargs):
        return self

    def first(self):
        return self.row


class _DemandDb:
    def __init__(self, demand):
        self.demand = demand

    def query(self, model):
        if model is MarketplaceRequest:
            return _Query(self.demand)
        if model is User:
            return _Query(SimpleNamespace(display_name="Merchant"))
        raise AssertionError(model)


def _signed_request(secret: str, user_id: str) -> str:
    payload = json.dumps(
        {"algorithm": "HMAC-SHA256", "user_id": user_id},
        separators=(",", ":"),
    ).encode("utf-8")
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
    signature = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).digest()
    return f"{encode(signature)}.{encode(payload)}"


def test_meta_signed_request_requires_a_valid_signature(monkeypatch):
    monkeypatch.setenv("GSN_SOCIAL_FACEBOOK_APP_SECRET", "test-secret")

    assert parse_meta_signed_request(
        _signed_request("test-secret", "meta-user-123")
    )["user_id"] == "meta-user-123"

    with pytest.raises(SocialProviderError, match="signature is invalid"):
        parse_meta_signed_request(
            _signed_request("wrong-secret", "meta-user-123")
        )


def test_public_demand_share_requires_public_authorization_and_excludes_protected():
    public = MarketplaceRequest(
        id=7,
        user_id=9,
        title="Need shelves",
        description="Public need",
        visibility_scope=VISIBILITY_SCOPE_PUBLIC,
        external_publication_authorized=True,
        status="open",
        expires_at=None,
    )
    assert _demand_share_payload(_DemandDb(public), request_id=7)["request_id"] == 7

    protected = MarketplaceRequest(
        id=8,
        user_id=9,
        title="Private need",
        description="[GSN_VISIBILITY_SCOPE:protected_target]\nPrivate",
        visibility_scope=VISIBILITY_SCOPE_PUBLIC,
        external_publication_authorized=True,
        status="open",
        expires_at=None,
    )
    assert is_protected_target_request(protected) is True
    with pytest.raises(HTTPException) as error:
        _demand_share_payload(_DemandDb(protected), request_id=8)
    assert error.value.status_code == 404


def test_community_visibility_is_not_public_visibility():
    demand = MarketplaceRequest(
        description="Community-only need",
        visibility_scope="community_visible",
        external_publication_authorized=True,
    )
    assert request_visibility_scope(demand) == "community_visible"
    assert is_protected_target_request(demand) is False
