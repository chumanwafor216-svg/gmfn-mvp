from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import IntegrityError

from app.api.routes import clans as clans_route
from app.core import auth
from app.core import clan_auth
from app.core.security import create_access_token
from app.db.database import SessionLocal
from app.db.models import (
    Clan,
    ClanInvite,
    ClanJoinRequest,
    ClanMembership,
    ClanQrPreApproval,
    MarketplaceProduct,
    MarketplaceShop,
    TrustEvent,
    User,
)
from app.db.notification_models import Notification
from app.db.verification_models import IdentityVerificationCheck
from app.main import app
from app.services.account_activation_service import issue_activation_grant


def _seed_join_context(*, invite_code: str = "legacy-code") -> None:
    with SessionLocal() as db:
        admin = User(id=1, email="admin@example.com", hashed_password="hashed", role="admin")
        clan = Clan(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
            invite_code=invite_code,
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        db.add(admin)
        db.add(clan)
        db.flush()
        db.add(
            ClanMembership(
                id=1,
                clan_id=1,
                user_id=1,
                role="admin",
                personal_pool_balance=0,
            )
        )
        db.commit()


def _seed_governance_profile_event() -> None:
    with SessionLocal() as db:
        db.add(
            TrustEvent(
                event_type="community.governance_profile_selected",
                clan_id=1,
                actor_user_id=1,
                subject_user_id=1,
                meta_json=json.dumps(
                    {
                        "reason": "entry_governance_profile_selected",
                        "community_type": "migrant_community",
                        "community_type_label": "Migrant Community",
                        "governance_weight": "light",
                        "governance_weight_label": "Light",
                        "preset_key": "light_migrant_support_network",
                        "preset_label": "Light Migrant Support Network",
                        "verification_mode": "light_member_verification",
                        "policies": {
                            "allow_public_invite_link": True,
                            "require_admin_approval_after_invite": True,
                        },
                        "requirements": {
                            "member_phone_required": True,
                            "rules_acceptance_required": True,
                            "passport_required_by_default": False,
                        },
                        "truth_boundary": "Recorded as setup evidence only.",
                    }
                ),
                created_at=datetime(2026, 8, 31, 12, 0, tzinfo=timezone.utc),
            )
        )
        db.commit()


def _join_payload(invite_code: str) -> dict[str, str]:
    return {
        "invite_code": invite_code,
        "first_name": "Arinze",
        "surname": "Nnamani",
        "phone_e164": "+2349071733533",
        "country": "Nigeria",
        "date_of_birth": "1984-03-21",
        "birth_country": "Nigeria",
        "birth_place": "Aba, Abia State",
        "country_of_origin": "Nigeria",
        "residential_area": "Wuse 2, Abuja",
        "business_name": "Business",
        "note": "With God all things are possible",
    }


def test_admin_can_manage_qr_preapproved_entry(client, override_clan_ctx_admin):
    _seed_join_context()

    create_res = client.post(
        "/clans/1/qr-preapprovals",
        json={
            "display_name": "Ada Market",
            "phone_e164": "+234 801 111 2222",
            "approval_note": "Known stall holder",
        },
        headers={"X-Clan-Id": "1"},
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    assert created["created"] is True
    item = created["item"]
    assert item["match_type"] == "phone"
    assert item["match_value"] == "+2348011112222"
    assert item["status"] == "active"

    update_res = client.post(
        "/clans/1/qr-preapprovals",
        json={
            "display_name": "Ada Market Updated",
            "phone_e164": "+2348011112222",
            "approval_note": "Still known",
        },
        headers={"X-Clan-Id": "1"},
    )
    assert update_res.status_code == 201, update_res.text
    updated = update_res.json()
    assert updated["created"] is False
    assert updated["item"]["display_name"] == "Ada Market Updated"

    list_res = client.get("/clans/1/qr-preapprovals", headers={"X-Clan-Id": "1"})
    assert list_res.status_code == 200, list_res.text
    listed = list_res.json()
    assert listed["total"] == 1
    assert listed["active_count"] == 1

    off_res = client.patch(
        f"/clans/1/qr-preapprovals/{item['id']}",
        json={"status": "inactive"},
        headers={"X-Clan-Id": "1"},
    )
    assert off_res.status_code == 200, off_res.text
    assert off_res.json()["item"]["status"] == "inactive"


def test_admin_can_bulk_import_qr_preapproved_entries(client, override_clan_ctx_admin):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanQrPreApproval(
                id=1,
                clan_id=1,
                added_by_user_id=1,
                match_type="phone",
                match_value="+2348011112222",
                display_name="Old Ada",
                phone_e164="+2348011112222",
                approval_note="Old record",
                status="inactive",
            )
        )
        db.commit()

    bulk_res = client.post(
        "/clans/1/qr-preapprovals/bulk",
        json={
            "entries": [
                {
                    "display_name": "Ada Market Updated",
                    "phone_e164": "+234 801 111 2222",
                    "approval_note": "Still accepted",
                },
                {
                    "display_name": "Email Member",
                    "email": "MEMBER@Example.COM",
                },
                {
                    "display_name": "GSN Member",
                    "gmfn_id": "gsn-4455",
                },
                {
                    "display_name": "Name Only",
                },
                {
                    "display_name": "Duplicate Ada",
                    "phone_e164": "+2348011112222",
                },
            ]
        },
        headers={"X-Clan-Id": "1"},
    )
    assert bulk_res.status_code == 201, bulk_res.text
    data = bulk_res.json()
    assert data["created_count"] == 2
    assert data["updated_count"] == 1
    assert data["skipped_count"] == 2
    assert data["total_received"] == 5
    assert len(data["skipped"]) == 2

    list_res = client.get("/clans/1/qr-preapprovals", headers={"X-Clan-Id": "1"})
    assert list_res.status_code == 200, list_res.text
    listed = list_res.json()
    assert listed["total"] == 3
    assert listed["active_count"] == 3

    with SessionLocal() as db:
        rows = db.query(ClanQrPreApproval).all()
        assert len(rows) == 3
        old = db.get(ClanQrPreApproval, 1)
        assert old is not None
        assert old.status == "active"
        assert old.display_name == "Ada Market Updated"
        assert old.approval_note == "Still accepted"
        assert db.query(ClanQrPreApproval).filter_by(match_type="email", match_value="member@example.com").count() == 1
        assert db.query(ClanQrPreApproval).filter_by(match_type="gmfn_id", match_value="GSN-4455").count() == 1

def test_public_qr_join_request_auto_approves_preapproved_phone(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="preapproved-code",
                qr_policy_key="reviewed_access",
                is_active=True,
                max_uses=25,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.add(
            ClanQrPreApproval(
                id=1,
                clan_id=1,
                added_by_user_id=1,
                match_type="phone",
                match_value="+2348011112222",
                display_name="Ada Market",
                phone_e164="+2348011112222",
                approval_note="Known member before QR rollout",
                status="active",
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": "preapproved-code",
            "first_name": "Ada",
            "surname": "Market",
            "phone_e164": "+234 801 111 2222",
            "country": "Nigeria",
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["result_status"] == "preapproved_request_approved"
    assert data["status"] == "approved"
    assert data["result_channel"] == "activation-ready"
    assert data["activation_required"] is True
    assert "activate-membership" in data["activation_path"]
    assert str(data["request_id"]) in data["activation_path"]
    assert "one-time account setup link" in data["activation_message"]
    assert "permanent GSN sign-in page" in data["activation_message"]
    assert "/login?force=1" in data["activation_message"]
    assert data["pending_status_path"].endswith(f"request_id={data['request_id']}")
    assert data["approval_result"]["status"] == "approved"
    assert data["approval_result"]["activation_required"] is True
    assert data["request"]["status"] == "approved"
    assert data["request"]["qr_preapproval_match"]["id"] == 1

    with SessionLocal() as db:
        join_request = db.query(ClanJoinRequest).one()
        preapproval = db.get(ClanQrPreApproval, 1)
        assert join_request.status == "approved"
        assert preapproval is not None
        assert preapproval.matched_join_request_id == join_request.id
        assert preapproval.matched_user_id == join_request.applicant_user_id
        assert preapproval.matched_at is not None
        assert db.query(ClanMembership).filter_by(clan_id=1, user_id=2).count() == 1
        assert db.query(clans_route.ClanJoinVote).filter_by(join_request_id=join_request.id).count() == 0
        approval_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == join_request.applicant_user_id,
                Notification.kind == "approval_success",
            )
            .first()
        )
        assert approval_notice is not None


def test_market_qr_preapproval_records_match_without_auto_approval(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="market-preapproved-code",
                qr_policy_key="market_access",
                is_active=True,
                max_uses=25,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.add(
            ClanQrPreApproval(
                id=1,
                clan_id=1,
                added_by_user_id=1,
                match_type="phone",
                match_value="+2348011112222",
                display_name="Ada Market",
                phone_e164="+2348011112222",
                approval_note="Known trader before QR rollout",
                status="active",
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": "market-preapproved-code",
            "first_name": "Ada",
            "surname": "Market",
            "phone_e164": "+234 801 111 2222",
            "country": "Nigeria",
        },
    )

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["result_status"] == "pending_request_created"
    assert data["request"]["status"] == "pending"
    assert data["request"]["qr_policy_key"] == "market_access"
    assert data["request"]["qr_preapproval_match"]["id"] == 1

    with SessionLocal() as db:
        join_request = db.query(ClanJoinRequest).one()
        preapproval = db.get(ClanQrPreApproval, 1)
        assert join_request.status == "pending"
        assert preapproval is not None
        assert preapproval.matched_join_request_id == join_request.id
        assert preapproval.matched_user_id == join_request.applicant_user_id
        assert preapproval.matched_at is not None
        assert db.query(ClanMembership).filter_by(clan_id=1, user_id=2).count() == 0
        approval_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 1,
                Notification.kind == "approval_request",
            )
            .first()
        )
        assert approval_notice is not None
        assert "Marketplace dues / permit access" in approval_notice.message


def test_public_join_request_accepts_clan_invite_record_code(client, override_clan_ctx_admin):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                qr_policy_key="strict_entry",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    preview_res = client.get("/clans/join-invite/preview?code=package-code")

    assert preview_res.status_code == 200, preview_res.text
    assert preview_res.json()["qr_policy_key"] == "strict_entry"

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["community_name"] == "Aberdeen City ICA"
    assert data["request"]["invite_id"] == 1
    assert data["request"]["qr_policy_key"] == "strict_entry"
    assert data["request"]["applicant_name"] == "Arinze Nnamani"
    assert data["request"]["applicant_phone_e164"] == "+2349071733533"
    assert data["request"]["applicant_email"] is None
    assert data["qr_policy_key"] == "strict_entry"
    assert data["lineage"]["invite_id"] == 1
    assert data["lineage"]["qr_policy_key"] == "strict_entry"
    assert data["lineage"]["invited_by_user_id"] == 1

    list_res = client.get("/clans/1/join-requests")
    assert list_res.status_code == 200, list_res.text
    listed_request = list_res.json()["items"][0]
    assert listed_request["qr_policy_key"] == "strict_entry"
    assert listed_request["applicant_name"] == "Arinze Nnamani"
    assert listed_request["applicant_phone_e164"] == "+2349071733533"
    assert listed_request["applicant_email"] is None

    approval_status_res = client.get(
        f"/clans/join-requests/{data['request']['id']}/status",
        headers={"X-Join-Status-Token": data["status_token"]},
    )
    assert approval_status_res.status_code == 200, approval_status_res.text
    approval_status = approval_status_res.json()
    assert approval_status["invite_id"] == 1
    assert approval_status["invite_code"] == "package-code"
    assert approval_status["qr_policy_key"] == "strict_entry"
    assert approval_status["qr_policy_label"] == "Strict school / professional body"

    phone_status_res = client.get(
        "/clans/join-invite/request-status"
        "?code=package-code&phone_e164=%2B2349071733533&community_code=GMFN-C-000001"
    )
    assert phone_status_res.status_code == 410, phone_status_res.text
    assert phone_status_res.json()["detail"]["code"] == "public_join_status_lookup_retired"

    with SessionLocal() as db:
        invite = db.get(ClanInvite, 1)
        join_request = db.query(ClanJoinRequest).first()
        applicant = db.get(User, int(data["user_id"]))
        assert invite is not None
        assert invite.uses == 1
        assert join_request is not None
        assert join_request.invite_id == 1
        notification = (
            db.query(Notification)
            .filter(Notification.kind == "approval_request")
            .first()
        )
        assert notification is not None
        assert "QR entry policy: Strict school / professional body." in notification.message
        assert applicant is not None
        assert applicant.display_name == "Arinze Nnamani"


def test_public_join_request_accepts_minimal_qr_applicant_details(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="qr-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": "qr-code",
            "first_name": "Ngozi",
            "surname": "Okafor",
            "phone_e164": "+2348070001111",
            "country": "Nigeria",
        },
    )

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["result_status"] == "pending_request_created"
    assert data["community_name"] == "Aberdeen City ICA"
    assert data["applicant_profile"]["date_of_birth"] is None
    assert data["applicant_profile"]["birth_place"] is None

    with SessionLocal() as db:
        join_request = db.query(ClanJoinRequest).first()
        applicant = db.get(User, int(data["user_id"]))
        assert join_request is not None
        assert join_request.status == "pending"
        assert applicant is not None
        assert applicant.display_name == "Ngozi Okafor"

def test_public_join_request_exposes_governance_profile_to_review_surfaces(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    _seed_governance_profile_event()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    payload = _join_payload("package-code")
    payload["rules_accepted"] = True
    payload["governance_preset_key_acknowledged"] = "light_migrant_support_network"
    create_res = client.post("/clans/join-requests", json=payload)

    assert create_res.status_code == 201, create_res.text
    request_profile = create_res.json()["request"]["governance_profile"]
    assert request_profile["preset_key"] == "light_migrant_support_network"
    assert request_profile["requirements"]["passport_required_by_default"] is False

    list_res = client.get("/clans/1/join-requests")

    assert list_res.status_code == 200, list_res.text
    listed_profile = list_res.json()["items"][0]["governance_profile"]
    assert listed_profile["community_type"] == "migrant_community"
    assert listed_profile["governance_weight"] == "light"
    assert listed_profile["preset_key"] == "light_migrant_support_network"

    create_body = create_res.json()
    status_res = client.get(
        f"/clans/join-requests/{create_body['request']['id']}/status",
        headers={"X-Join-Status-Token": create_body["status_token"]},
    )

    assert status_res.status_code == 200, status_res.text
    status_profile = status_res.json()["governance_profile"]
    assert status_profile["preset_key"] == "light_migrant_support_network"
    assert status_profile["requirements"]["passport_required_by_default"] is False

def test_public_join_request_requires_rules_acceptance_when_profile_requires_it(client):
    _seed_join_context()
    _seed_governance_profile_event()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 422, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "community_rules_acceptance_required"
    assert detail["governance_profile"]["preset_key"] == "light_migrant_support_network"

def test_public_join_invite_preview_reports_ready_invite(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get("/clans/join-invite/preview?code=package-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["community_name"] == "Aberdeen City ICA"
    assert "invite_id" not in data
    assert "community_id" not in data
    assert "invited_by_user_id" not in data
    assert data["invited_by_display"] == "A GSN member"
    assert "invited_by_email" not in data


def test_public_join_invite_preview_uses_safe_inviter_display_without_contact(client):
    _seed_join_context()

    with SessionLocal() as db:
        inviter = db.get(User, 1)
        inviter.display_name = "Pastor Ada"
        db.add(inviter)
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="safe-display-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get("/clans/join-invite/preview?code=safe-display-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert "invite_id" not in data
    assert "community_id" not in data
    assert "invited_by_user_id" not in data
    assert data["invited_by_display"] == "Pastor Ada"
    assert "admin@example.com" not in json.dumps(data)


def test_public_join_invite_preview_uses_only_inviter_owned_public_shop_media(client):
    _seed_join_context()

    with SessionLocal() as db:
        inviter = db.get(User, 1)
        inviter.display_name = "Pastor Ada"
        other_member = User(
            id=2,
            email="other-member@example.com",
            hashed_password="hashed",
            display_name="Other Seller",
            role="user",
            gmfn_id="GMFN-U-OTHER",
        )
        inviter_shop = MarketplaceShop(
            id=11,
            clan_id=1,
            owner_user_id=1,
            name="Ada Community Shop",
            image_url="/uploads/marketplace/images/ada-public.jpg",
            is_active=True,
        )
        other_shop = MarketplaceShop(
            id=12,
            clan_id=1,
            owner_user_id=2,
            name="Other Community Shop",
            image_url="/uploads/marketplace/images/other-public.jpg",
            is_active=True,
        )
        db.add_all([inviter, other_member, inviter_shop, other_shop])
        db.flush()
        db.add_all(
            [
                MarketplaceProduct(
                    id=21,
                    clan_id=1,
                    shop_id=11,
                    seller_user_id=1,
                    name="Ada public item",
                    image_url="/uploads/marketplace/images/ada-item.jpg",
                    visibility_mode="public",
                    is_active=True,
                ),
                MarketplaceProduct(
                    id=22,
                    clan_id=1,
                    shop_id=12,
                    seller_user_id=2,
                    name="Other public item",
                    image_url="/uploads/marketplace/images/other-item.jpg",
                    visibility_mode="public",
                    is_active=True,
                ),
            ]
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="sender-media-code",
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get("/clans/join-invite/preview?code=sender-media-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["invited_by_display"] == "Pastor Ada"
    assert data["shop_name"] == "Ada Community Shop"
    assert data["shop_image_url"] == "/uploads/marketplace/images/ada-public.jpg"
    assert data["product_name"] == "Ada public item"
    assert data["product_image_url"] == "/uploads/marketplace/images/ada-item.jpg"
    assert "Other Community Shop" not in json.dumps(data)
    assert "other-public.jpg" not in json.dumps(data)


def test_public_join_invite_preview_exposes_governance_profile(client):
    _seed_join_context()
    _seed_governance_profile_event()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get("/clans/join-invite/preview?code=package-code")

    assert res.status_code == 200, res.text
    profile = res.json()["governance_profile"]
    assert profile["community_type"] == "migrant_community"
    assert profile["governance_weight"] == "light"
    assert profile["preset_key"] == "light_migrant_support_network"
    assert profile["requirements"]["passport_required_by_default"] is False
    assert profile["truth_boundary"].startswith("Recorded as setup evidence only")


def test_public_join_invite_preview_reports_invalid_invite_without_throwing(client):
    _seed_join_context()

    res = client.get("/clans/join-invite/preview?code=missing-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is False
    assert data["status"] == "not_found"
    assert "fresh GSN invite link" in data["message"]


def test_public_join_invite_preview_accepts_legacy_clan_invite_code_when_no_live_share_link_exists(client):
    _seed_join_context(invite_code="legacy-code")

    res = client.get("/clans/join-invite/preview?code=legacy-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["invite_code"] == "legacy-code"
    assert data["community_name"] == "Aberdeen City ICA"


def test_public_join_invite_preview_recovers_latest_live_invite_from_legacy_clan_invite_code(client):
    _seed_join_context(invite_code="legacy-code")

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="latest-live-code",
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get("/clans/join-invite/preview?code=legacy-code")

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["invite_code"] == "latest-live-code"
    assert "latest live invitation" in data["message"].lower()


def test_public_join_invite_preview_recovers_latest_invite_from_community_code(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="latest-live-code",
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get(
        "/clans/join-invite/preview?code=missing-code&community_code=GMFN-C-000001"
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["invite_code"] == "latest-live-code"
    assert "latest live invitation" in data["message"].lower()


def test_public_join_invite_preview_recovers_from_retired_invite_code(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="old-retired-code",
                is_active=False,
                revoked_at=now - timedelta(minutes=5),
                max_uses=100,
                uses=0,
                created_at=now - timedelta(minutes=10),
                expires_at=now + timedelta(days=7),
            )
        )
        db.add(
            ClanInvite(
                id=2,
                clan_id=1,
                created_by_user_id=1,
                code="latest-live-code",
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=now,
                expires_at=now + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get(
        "/clans/join-invite/preview?code=old-retired-code&community_code=GMFN-C-000001"
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["invite_code"] == "latest-live-code"
    assert "newer live invitation" in data["message"].lower()


def test_public_join_invite_preview_prefers_qr_policy_recovery_hint(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="old-strict-qr-code",
                qr_policy_key="strict_entry",
                is_active=False,
                revoked_at=now - timedelta(minutes=5),
                max_uses=100,
                uses=0,
                created_at=now - timedelta(minutes=30),
                expires_at=now + timedelta(days=7),
            )
        )
        db.add(
            ClanInvite(
                id=2,
                clan_id=1,
                created_by_user_id=1,
                code="live-strict-qr-code",
                qr_policy_key="strict_entry",
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=now - timedelta(minutes=10),
                expires_at=now + timedelta(days=7),
            )
        )
        db.add(
            ClanInvite(
                id=3,
                clan_id=1,
                created_by_user_id=1,
                code="newer-ordinary-code",
                qr_policy_key=None,
                is_active=True,
                max_uses=100,
                uses=0,
                created_at=now,
                expires_at=now + timedelta(days=7),
            )
        )
        db.commit()

    res = client.get(
        "/clans/join-invite/preview"
        "?code=old-strict-qr-code"
        "&community_code=GMFN-C-000001"
        "&qr_policy=strict_entry"
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["valid"] is True
    assert data["status"] == "ready"
    assert data["invite_code"] == "live-strict-qr-code"
    assert data["qr_policy_key"] == "strict_entry"
    assert "newer live invitation" in data["message"].lower()


def test_public_join_invite_request_status_uses_qr_policy_hint_without_invite_row(client):
    _seed_join_context()

    res = client.get(
        "/clans/join-invite/request-status"
        "?code=missing-code"
        "&phone_e164=%2B447700900123"
        "&community_code=GMFN-C-000001"
        "&qr_policy=strict_entry"
    )

    assert res.status_code == 410, res.text
    assert res.json()["detail"]["code"] == "public_join_status_lookup_retired"


def test_shareable_join_invite_max_uses_defaults_to_reusable_value():
    clan = Clan(id=1, invite_max_uses=None)

    assert clans_route._shareable_join_invite_max_uses(clan, None) == 100


def test_shareable_join_invite_max_uses_respects_requested_value():
    clan = Clan(id=1, invite_max_uses=None)

    assert clans_route._shareable_join_invite_max_uses(clan, 5) == 5


def test_public_join_request_accepts_short_lived_invite_during_daily_pilot_window(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="short-lived-package",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=now - timedelta(hours=2),
                expires_at=now - timedelta(hours=1),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("short-lived-package"))

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["request"]["invite_id"] == 1


def test_public_join_request_notifies_all_active_reviewers_not_only_admins(client):
    _seed_join_context()

    with SessionLocal() as db:
        reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(reviewer)
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=3,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 201, res.text

    with SessionLocal() as db:
        notifications = (
            db.query(Notification)
            .filter(Notification.kind == "approval_request")
            .order_by(Notification.user_id.asc(), Notification.id.asc())
            .all()
        )

        assert [int(row.user_id) for row in notifications] == [1, 3]
        assert all(
            row.action_url == "/app/community/1/join-requests?request_id=1&community_code=GMFN-C-000001"
            for row in notifications
        )
        assert all("GMFN-C-000001" in row.message for row in notifications)


def test_public_join_request_notifies_inviter_when_not_an_active_reviewer(client):
    _seed_join_context()

    with SessionLocal() as db:
        inviter = User(
            id=2,
            email="inviter@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(inviter)
        db.flush()
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=2,
                code="inviter-notification-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json=_join_payload("inviter-notification-code"),
    )

    assert res.status_code == 201, res.text

    with SessionLocal() as db:
        notifications = (
            db.query(Notification)
            .order_by(Notification.user_id.asc(), Notification.id.asc())
            .all()
        )

        assert [(int(row.user_id), row.kind) for row in notifications] == [
            (1, "approval_request"),
            (2, "community.invite.pending"),
        ]
        inviter_notice = notifications[1]
        assert inviter_notice.action_url == (
            "/app/community/1/join-requests?request_id=1&community_code=GMFN-C-000001"
        )
        assert "submitted a request" in inviter_notice.message


def test_public_join_request_counts_only_activated_members_for_threshold_and_notifications(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        pending_placeholder = User(
            id=2,
            email="447903165266@pending.gmfn.local",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        active_reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([pending_placeholder, active_reviewer])
        db.flush()
        db.add_all(
            [
                ClanMembership(
                    id=2,
                    clan_id=1,
                    user_id=2,
                    role="user",
                    personal_pool_balance=0,
                ),
                ClanMembership(
                    id=3,
                    clan_id=1,
                    user_id=3,
                    role="user",
                    personal_pool_balance=0,
                ),
                ClanInvite(
                    id=1,
                    clan_id=1,
                    created_by_user_id=1,
                    code="package-code",
                    is_active=True,
                    max_uses=3,
                    uses=0,
                    created_at=datetime.now(timezone.utc),
                    expires_at=datetime.now(timezone.utc) + timedelta(days=7),
                ),
            ]
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["request"]["active_member_count"] == 2
    assert data["request"]["required_approvals"] == 1

    with SessionLocal() as db:
        notifications = (
            db.query(Notification)
            .filter(Notification.kind == "approval_request")
            .order_by(Notification.user_id.asc(), Notification.id.asc())
            .all()
        )

        assert [int(row.user_id) for row in notifications] == [1, 3]


def test_notifications_endpoint_backfills_missing_join_review_notice_for_late_reviewer(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))
    assert res.status_code == 201, res.text

    with SessionLocal() as db:
        reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(reviewer)
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=3,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.commit()

    def fake_current_user():
        return SimpleNamespace(
            id=3,
            email="reviewer@example.com",
            role="user",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth.get_current_user] = fake_current_user
    try:
        first = client.get("/notifications/me")
        assert first.status_code == 200, first.text
        second = client.get("/notifications/me")
        assert second.status_code == 200, second.text
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)

    with SessionLocal() as db:
        notifications = (
            db.query(Notification)
            .filter(
                Notification.user_id == 3,
                Notification.kind == "approval_request",
            )
            .order_by(Notification.id.asc())
            .all()
        )

        assert len(notifications) == 1
        assert notifications[0].action_url == (
            "/app/community/1/join-requests?request_id=1&community_code=GMFN-C-000001"
        )


def test_notifications_endpoint_retires_join_review_notice_after_request_is_done(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="approved",
                created_at=datetime.now(timezone.utc),
                decided_at=datetime.now(timezone.utc),
            )
        )
        db.add(
            Notification(
                id=1,
                user_id=1,
                kind="approval_request",
                title="New join request",
                message="Donatus wants to join Aberdeen City ICA (GMFN-C-000001).",
                action_url="/app/community/1/join-requests?request_id=1&community_code=GMFN-C-000001",
                action_label="Review",
                is_read=False,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth.get_current_user] = fake_current_user
    try:
        res = client.get("/notifications/me")
        assert res.status_code == 200, res.text
        item = res.json()["items"][0]
        assert item["id"] == 1
        assert item["is_read"] is True
        assert item["join_request_id"] == 1
        assert item["join_request_status"] == "approved"
        assert item["join_request_resolved"] is True

        unread = client.get("/notifications/me?unread_only=true")
        assert unread.status_code == 200, unread.text
        assert unread.json()["items"] == []
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)

    with SessionLocal() as db:
        notification = db.get(Notification, 1)
        assert notification is not None
        assert notification.is_read is True
        assert notification.read_at is not None


def test_notifications_endpoint_retires_legacy_join_review_notice_when_queue_is_clear(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            Notification(
                id=1,
                user_id=1,
                kind="approval_request",
                title="Pending join request",
                message="A historic request was waiting for community review.",
                action_url="/app/community/1/join-requests",
                action_label="Review",
                is_read=False,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth.get_current_user] = fake_current_user
    try:
        response = client.get("/notifications/me")
        assert response.status_code == 200, response.text
        item = response.json()["items"][0]
        assert item["is_read"] is True
        assert item["attention_actionable"] is False
        assert item["join_request_status"] == "resolved"
        assert item["join_request_resolved"] is True

        unread = client.get("/notifications/me?unread_only=true")
        assert unread.status_code == 200, unread.text
        assert unread.json()["items"] == []
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)


def test_notifications_endpoint_limits_visible_items_to_twenty(client):
    with SessionLocal() as db:
        db.add(
            User(
                id=1,
                email="member@example.com",
                hashed_password="hashed",
                role="user",
            )
        )
        db.flush()
        for index in range(25):
            db.add(
                Notification(
                    user_id=1,
                    kind="community.notice.posted",
                    title=f"Official notice {index + 1}",
                    message=f"Community post notification {index + 1}",
                    action_url="/app/community",
                    action_label="Open Community",
                    is_read=False,
                    created_at=datetime.now(timezone.utc) + timedelta(seconds=index),
                )
            )
        db.commit()

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="member@example.com",
            role="user",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth.get_current_user] = fake_current_user
    try:
        default_res = client.get("/notifications/me")
        assert default_res.status_code == 200, default_res.text
        default_items = default_res.json()["items"]
        assert len(default_items) == 20
        assert default_items[0]["title"] == "Official notice 25"
        assert default_items[-1]["title"] == "Official notice 6"

        high_res = client.get("/notifications/me?limit=100")
        assert high_res.status_code == 200, high_res.text
        assert len(high_res.json()["items"]) == 20

        pilot_res = client.get("/notifications/me?limit=15")
        assert pilot_res.status_code == 200, pilot_res.text
        assert len(pilot_res.json()["items"]) == 15
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)


def test_public_join_request_creates_pending_activation_identity(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 201, res.text

    with SessionLocal() as db:
        applicant = (
            db.query(User)
            .filter(User.email == "2349071733533@pending.gmfn.local")
            .first()
        )
        assert applicant is not None
        assert applicant.hashed_password == "PENDING_APPROVAL"
        assert applicant.gmfn_id is None
        assert (
            db.query(ClanMembership)
            .filter(
                ClanMembership.user_id == int(applicant.id),
                ClanMembership.left_at.is_(None),
            )
            .count()
            == 0
        )


def test_public_join_request_existing_phone_requires_gsn_id_instead_of_duplicate(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="existing-phone@example.com",
                phone_e164="+2349071733533",
                gmfn_id="GMFN-U-PHONEEXISTS",
                hashed_password="hashed",
                role="user",
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert res.status_code == 409, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "existing_gsn_id_required"
    assert detail["gmfn_id"] == "GMFN-U-PHONEEXISTS"

    with SessionLocal() as db:
        assert db.query(User).count() == 2
        assert (
            db.query(User)
            .filter(User.email == "2349071733533@pending.gmfn.local")
            .first()
            is None
        )
        assert db.query(ClanJoinRequest).count() == 0


def test_public_join_request_existing_gmfn_id_requires_sign_in(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="existing-gsn@example.com",
                phone_e164="+2348000000099",
                gmfn_id="GMFN-U-EXISTING123",
                hashed_password="hashed",
                role="user",
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": "package-code",
            "existing_gmfn_id": "GMFN-U-EXISTING123",
        },
    )
    assert res.status_code == 401, res.text
    assert res.json()["detail"]["code"] == "existing_gsn_sign_in_required"

    with SessionLocal() as db:
        assert db.query(User).count() == 2
        assert db.query(ClanJoinRequest).count() == 0


def test_public_join_request_unknown_existing_gmfn_id_does_not_create_identity(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": "package-code",
            "existing_gmfn_id": "GMFN-U-NOTFOUND",
        },
    )

    assert res.status_code == 401, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "existing_gsn_sign_in_required"

    with SessionLocal() as db:
        assert db.query(User).count() == 1
        assert db.query(ClanJoinRequest).count() == 0


def test_public_join_request_profile_match_requires_identity_review(client):
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="existing-profile@example.com",
            phone_e164="+2348011113050",
            gmfn_id="GMFN-U-JOINPROFILE",
            hashed_password="hashed",
            role="user",
            display_name="Arinze Nnamani",
        )
        db.add(existing_user)
        db.flush()
        db.add(
            IdentityVerificationCheck(
                user_id=int(existing_user.id),
                verification_type="identity_profile",
                region_code="NG",
                provider_key="entry.profile_and_device",
                status="recorded",
                subject_reference="Arinze Nnamani",
                confidence_score=20,
                explanation="Existing registration profile evidence.",
                submitted_payload_json=json.dumps(
                    {
                        "display_name": "Arinze Nnamani",
                        "date_of_birth": "1984-03-21",
                        "country": "Nigeria",
                        "country_key": "NG",
                        "birth_country": "Nigeria",
                        "birth_country_key": "NG",
                        "birth_place": "Aba, Abia State",
                        "birth_place_key": "ABAABIASTATE",
                        "country_of_origin": "Nigeria",
                        "country_of_origin_key": "NG",
                        "residential_area": "Wuse 2, Abuja",
                        "residential_area_key": "WUSE2ABUJA",
                    }
                ),
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            **_join_payload("package-code"),
            "phone_e164": "+2348011113999",
        },
    )

    assert res.status_code == 409, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "join_identity_match_review_required"
    assert detail["signal"] == "profile_composite_match"
    assert detail["gmfn_id"] == "GMFN-U-JOINPROFILE"
    assert detail["next_action"] == "use_gsn_id_or_identity_review"

    with SessionLocal() as db:
        assert db.query(User).count() == 2
        assert (
            db.query(User)
            .filter(User.email == "2348011113999@pending.gmfn.local")
            .first()
            is None
        )
        assert db.query(ClanJoinRequest).count() == 0


def test_logged_in_existing_member_join_request_reuses_global_identity(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="owner-a@example.com",
            phone_e164="+2348000000002",
            gmfn_id="GMFN-U-OWNERA",
            hashed_password="hashed",
            role="user",
        )
        own_clan = Clan(
            id=2,
            name="Owner A Community",
            marketplace_name="Owner A Marketplace",
            invite_code="owner-a-code",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        db.add_all([existing_user, own_clan])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=2,
                user_id=2,
                role="admin",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    token = create_access_token({"sub": "owner-a@example.com"})
    res = client.post(
        "/clans/join-requests",
        json={"invite_code": "package-code"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["existing_identity"] is True
    assert data["identity_reused"] is True
    assert data["user_id"] == 2
    assert data["gmfn_id"] == "GMFN-U-OWNERA"
    assert data["request"]["applicant_user_id"] == 2
    assert data["request"]["applicant_gmfn_id"] == "GMFN-U-OWNERA"

    with SessionLocal() as db:
        assert db.query(User).count() == 2
        assert (
            db.query(User)
            .filter(User.email == "2348000000002@pending.gmfn.local")
            .first()
            is None
        )
        request = db.query(ClanJoinRequest).first()
        invite = db.get(ClanInvite, 1)
        assert request is not None
        assert request.applicant_user_id == 2
        assert invite is not None
        assert invite.uses == 1


def test_logged_in_existing_member_repeated_join_request_is_idempotent(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="existing@example.com",
                phone_e164="+2348000000003",
                gmfn_id="GMFN-U-EXISTING",
                hashed_password="hashed",
                role="user",
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    token = create_access_token({"sub": "existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    first = client.post("/clans/join-requests", json={"invite_code": "package-code"}, headers=headers)
    assert first.status_code == 201, first.text

    second = client.post("/clans/join-requests", json={"invite_code": "package-code"}, headers=headers)
    assert second.status_code == 409, second.text
    detail = second.json()["detail"]
    assert detail["code"] == "pending_request_exists"
    assert detail["request_id"] == first.json()["request"]["id"]
    assert detail["gmfn_id"] == "GMFN-U-EXISTING"
    assert detail["existing_identity"] is True
    assert detail["identity_reused"] is True

    with SessionLocal() as db:
        assert db.query(ClanJoinRequest).count() == 1
        invite = db.get(ClanInvite, 1)
        assert invite is not None
        assert invite.uses == 1


def test_database_rejects_duplicate_pending_join_request_for_same_user_and_clan(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="pending-db-guard@example.com",
                phone_e164="+2348000000010",
                gmfn_id="GMFN-U-PENDING-GUARD",
                hashed_password="hashed",
                role="user",
            )
        )
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

        db.add(
            ClanJoinRequest(
                id=2,
                clan_id=1,
                applicant_user_id=2,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()


def test_logged_in_existing_member_invite_returns_already_member_without_duplicate(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="member@example.com",
                phone_e164="+2348000000004",
                gmfn_id="GMFN-U-MEMBER",
                hashed_password="hashed",
                role="user",
            )
        )
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    token = create_access_token({"sub": "member@example.com"})
    res = client.post(
        "/clans/join-requests",
        json={"invite_code": "package-code"},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["result_status"] == "already_member"
    assert data["gmfn_id"] == "GMFN-U-MEMBER"
    assert data["membership"]["user_id"] == 2

    with SessionLocal() as db:
        assert db.query(ClanJoinRequest).count() == 0
        invite = db.get(ClanInvite, 1)
        assert invite is not None
        assert invite.uses == 0


def test_select_community_requires_existing_membership(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="outsider@example.com",
                phone_e164="+2348000000006",
                gmfn_id="GMFN-U-OUTSIDER",
                hashed_password="hashed",
                role="user",
            )
        )
        db.commit()

    token = create_access_token({"sub": "outsider@example.com"})
    res = client.post(
        "/clans/1/select",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert res.status_code == 403, res.text
    assert "Join or be approved" in res.json()["detail"]

    with SessionLocal() as db:
        membership = (
            db.query(ClanMembership)
            .filter(ClanMembership.clan_id == 1, ClanMembership.user_id == 2)
            .first()
        )
        assert membership is None


def test_existing_member_can_switch_active_community_without_identity_change(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        user = User(
            id=2,
            email="multi@example.com",
            phone_e164="+2348000000007",
            gmfn_id="GMFN-U-MULTI",
            hashed_password="hashed",
            role="user",
        )
        second_clan = Clan(
            id=2,
            name="Second Community",
            marketplace_name="Second Marketplace",
            invite_code="second-code",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        db.add_all([user, second_clan])
        db.flush()
        db.add_all(
            [
                ClanMembership(
                    id=2,
                    clan_id=1,
                    user_id=2,
                    role="user",
                    personal_pool_balance=0,
                ),
                ClanMembership(
                    id=3,
                    clan_id=2,
                    user_id=2,
                    role="admin",
                    personal_pool_balance=0,
                ),
            ]
        )
        db.commit()

    token = create_access_token({"sub": "multi@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    switch_res = client.post(
        "/community/active",
        json={"clan_id": 2},
        headers=headers,
    )
    assert switch_res.status_code == 200, switch_res.text
    switch_body = switch_res.json()
    assert switch_body["active_clan_id"] == 2
    assert switch_body["membership_role"] == "admin"

    active_res = client.get("/community/active", headers=headers)
    assert active_res.status_code == 200, active_res.text
    active_body = active_res.json()
    assert active_body["active_clan_id"] == 2
    assert active_body["membership_role"] == "admin"

    clans_res = client.get("/clans/me", headers=headers)
    assert clans_res.status_code == 200, clans_res.text
    clan_ids = {int(row["id"]) for row in clans_res.json()["items"]}
    assert clan_ids == {1, 2}

    me_res = client.get("/auth/me", headers=headers)
    assert me_res.status_code == 200, me_res.text
    assert me_res.json()["gmfn_id"] == "GMFN-U-MULTI"

    with SessionLocal() as db:
        assert db.get(User, 2).gmfn_id == "GMFN-U-MULTI"


def test_existing_member_creates_second_community_without_new_identity(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="community-builder@example.com",
            phone_e164="+2348000000011",
            gmfn_id="GMFN-U-BUILDER",
            hashed_password="hashed",
            role="user",
        )
        db.add(existing_user)
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.commit()

    token = create_access_token({"sub": "community-builder@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    create_res = client.post(
        "/clans/",
        json={
            "name": "Builder Second Community",
            "description": "Second community owned by an existing member",
        },
        headers=headers,
    )
    assert create_res.status_code == 201, create_res.text
    new_clan = create_res.json()
    assert new_clan["name"] == "Builder Second Community"
    new_clan_id = int(new_clan["id"])

    clans_res = client.get("/clans/me", headers=headers)
    assert clans_res.status_code == 200, clans_res.text
    clan_ids = {int(row["id"]) for row in clans_res.json()["items"]}
    assert clan_ids == {1, new_clan_id}

    with SessionLocal() as db:
        assert db.query(User).filter(User.id == 2).count() == 1
        assert db.get(User, 2).gmfn_id == "GMFN-U-BUILDER"
        memberships = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 2)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )
        assert [int(row.clan_id) for row in memberships] == [1, new_clan_id]
        assert [row.role for row in memberships] == ["user", "admin"]


def test_direct_clan_join_reuses_existing_identity_and_is_idempotent(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="direct-clan-existing@example.com",
            phone_e164="+2348000000009",
            gmfn_id="GMFN-U-DIRECT-CLAN",
            hashed_password="hashed",
            role="user",
        )
        own_clan = Clan(
            id=2,
            name="Direct Clan Owner",
            marketplace_name="Direct Clan Owner Marketplace",
            invite_code="direct-clan-owner-code",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        db.add_all([existing_user, own_clan])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=2,
                user_id=2,
                role="admin",
                personal_pool_balance=0,
            )
        )
        db.commit()

    token = create_access_token({"sub": "direct-clan-existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    first = client.post("/clans/1/join", headers=headers)
    assert first.status_code == 201, first.text
    first_body = first.json()
    assert first_body["result_status"] == "joined_successfully"
    assert first_body["user_id"] == 2
    assert first_body["gmfn_id"] == "GMFN-U-DIRECT-CLAN"
    assert first_body["identity_reused"] is True
    assert first_body["membership"]["role"] == "user"

    second = client.post("/clans/1/join", headers=headers)
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert second_body["result_status"] == "already_member"
    assert second_body["user_id"] == 2
    assert second_body["gmfn_id"] == "GMFN-U-DIRECT-CLAN"
    assert second_body["membership"]["role"] == "user"

    with SessionLocal() as db:
        assert db.query(User).filter(User.id == 2).count() == 1
        memberships = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 2)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )
        assert [int(row.clan_id) for row in memberships] == [1, 2]
        assert [row.role for row in memberships] == ["user", "admin"]
        assert db.get(User, 2).gmfn_id == "GMFN-U-DIRECT-CLAN"


def test_two_community_owners_can_mutually_join_without_duplicate_identity(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        owner_a = User(
            id=2,
            email="mutual-owner-a@example.com",
            phone_e164="+2348000000012",
            gmfn_id="GMFN-U-MUTUAL-A",
            hashed_password="hashed",
            role="user",
        )
        owner_b = User(
            id=3,
            email="mutual-owner-b@example.com",
            phone_e164="+2348000000013",
            gmfn_id="GMFN-U-MUTUAL-B",
            hashed_password="hashed",
            role="user",
        )
        community_a = Clan(
            id=2,
            name="Mutual Community A",
            marketplace_name="Mutual Marketplace A",
            invite_code="mutual-a-legacy",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        community_b = Clan(
            id=3,
            name="Mutual Community B",
            marketplace_name="Mutual Marketplace B",
            invite_code="mutual-b-legacy",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        invite_a = ClanInvite(
            id=1,
            clan_id=2,
            created_by_user_id=2,
            code="mutual-a-invite",
            is_active=True,
            max_uses=3,
            uses=0,
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        )
        invite_b = ClanInvite(
            id=2,
            clan_id=3,
            created_by_user_id=3,
            code="mutual-b-invite",
            is_active=True,
            max_uses=3,
            uses=0,
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add_all([owner_a, owner_b, community_a, community_b, invite_a, invite_b])
        db.flush()
        db.add_all(
            [
                ClanMembership(
                    id=2,
                    clan_id=2,
                    user_id=2,
                    role="admin",
                    personal_pool_balance=0,
                ),
                ClanMembership(
                    id=3,
                    clan_id=3,
                    user_id=3,
                    role="admin",
                    personal_pool_balance=0,
                ),
            ]
        )
        db.commit()

    token_a = create_access_token({"sub": "mutual-owner-a@example.com"})
    token_b = create_access_token({"sub": "mutual-owner-b@example.com"})

    a_joins_b = client.post(
        "/community/join-by-invite",
        json={"invite_code": "mutual-b-invite"},
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert a_joins_b.status_code == 200, a_joins_b.text
    assert a_joins_b.json()["joined_user_id"] == 2
    assert a_joins_b.json()["gmfn_id"] == "GMFN-U-MUTUAL-A"
    assert a_joins_b.json()["result_status"] == "joined_successfully"

    b_joins_a = client.post(
        "/community/join-by-invite",
        json={"invite_code": "mutual-a-invite"},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert b_joins_a.status_code == 200, b_joins_a.text
    assert b_joins_a.json()["joined_user_id"] == 3
    assert b_joins_a.json()["gmfn_id"] == "GMFN-U-MUTUAL-B"
    assert b_joins_a.json()["result_status"] == "joined_successfully"

    with SessionLocal() as db:
        assert db.query(User).filter(User.id.in_([2, 3])).count() == 2
        assert db.get(User, 2).gmfn_id == "GMFN-U-MUTUAL-A"
        assert db.get(User, 3).gmfn_id == "GMFN-U-MUTUAL-B"

        memberships_a = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 2)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )
        memberships_b = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 3)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )

        assert [(int(row.clan_id), row.role) for row in memberships_a] == [
            (2, "admin"),
            (3, "user"),
        ]
        assert [(int(row.clan_id), row.role) for row in memberships_b] == [
            (2, "user"),
            (3, "admin"),
        ]


def test_direct_invite_join_sets_active_context_and_reuses_identity(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="direct-existing@example.com",
            phone_e164="+2348000000008",
            gmfn_id="GMFN-U-DIRECT",
            hashed_password="hashed",
            role="user",
        )
        own_clan = Clan(
            id=2,
            name="Direct Existing Owner",
            marketplace_name="Direct Owner Marketplace",
            invite_code="direct-owner-code",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        invite = ClanInvite(
            id=1,
            clan_id=1,
            created_by_user_id=1,
            code="direct-package-code",
            is_active=True,
            max_uses=3,
            uses=0,
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add_all([existing_user, own_clan, invite])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=2,
                user_id=2,
                role="admin",
                personal_pool_balance=0,
            )
        )
        db.commit()

    token = create_access_token({"sub": "direct-existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    join_res = client.post(
        "/community/join-by-invite",
        json={"invite_code": "direct-package-code"},
        headers=headers,
    )
    assert join_res.status_code == 200, join_res.text
    join_body = join_res.json()
    assert join_body["joined_user_id"] == 2
    assert join_body["gmfn_id"] == "GMFN-U-DIRECT"
    assert join_body["result_status"] == "joined_successfully"
    assert join_body["identity_reused"] is True

    active_res = client.get("/community/active", headers=headers)
    assert active_res.status_code == 200, active_res.text
    assert active_res.json()["active_clan_id"] == 1

    with SessionLocal() as db:
        assert db.query(User).count() == 2
        memberships = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 2)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )
        assert [int(row.clan_id) for row in memberships] == [1, 2]
        assert [row.role for row in memberships] == ["user", "admin"]
        assert db.get(User, 2).gmfn_id == "GMFN-U-DIRECT"


def test_direct_invite_join_issues_one_missing_global_id_for_same_existing_user(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="legacy-direct-existing@example.com",
            phone_e164="+2348000000018",
            gmfn_id=None,
            hashed_password="hashed",
            role="user",
        )
        own_clan = Clan(
            id=2,
            name="Legacy Direct Existing Owner",
            marketplace_name="Legacy Direct Marketplace",
            invite_code="legacy-direct-owner-code",
            invite_created_at=datetime.now(timezone.utc),
            invite_expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            invite_uses=0,
        )
        invite = ClanInvite(
            id=1,
            clan_id=1,
            created_by_user_id=1,
            code="legacy-direct-package-code",
            is_active=True,
            max_uses=3,
            uses=0,
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add_all([existing_user, own_clan, invite])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=2,
                user_id=2,
                role="admin",
                personal_pool_balance=0,
            )
        )
        db.commit()

    token = create_access_token({"sub": "legacy-direct-existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    join_res = client.post(
        "/community/join-by-invite",
        json={"invite_code": "legacy-direct-package-code"},
        headers=headers,
    )
    assert join_res.status_code == 200, join_res.text
    join_body = join_res.json()
    assert join_body["joined_user_id"] == 2
    assert join_body["gmfn_id"].startswith("GMFN-U-")
    assert join_body["result_status"] == "joined_successfully"
    assert join_body["identity_reused"] is True

    with SessionLocal() as db:
        user = db.get(User, 2)
        assert db.query(User).count() == 2
        assert user.gmfn_id == join_body["gmfn_id"]
        memberships = (
            db.query(ClanMembership)
            .filter(ClanMembership.user_id == 2)
            .order_by(ClanMembership.clan_id.asc())
            .all()
        )
        assert [int(row.clan_id) for row in memberships] == [1, 2]
        assert [row.role for row in memberships] == ["user", "admin"]


def test_legacy_invites_join_issues_one_missing_global_id_for_same_existing_user(client):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="legacy-invites-existing@example.com",
            phone_e164="+2348000000019",
            gmfn_id=None,
            hashed_password="hashed",
            role="user",
        )
        invite = ClanInvite(
            id=1,
            clan_id=1,
            created_by_user_id=1,
            code="legacy-invites-package-code",
            is_active=True,
            max_uses=3,
            uses=0,
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add_all([existing_user, invite])
        db.commit()

    token = create_access_token({"sub": "legacy-invites-existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    join_res = client.post(
        "/invites/join",
        json={"code": "legacy-invites-package-code"},
        headers=headers,
    )
    assert join_res.status_code == 200, join_res.text
    join_body = join_res.json()
    assert join_body["user_id"] == 2
    assert join_body["gmfn_id"].startswith("GMFN-U-")
    assert join_body["result_status"] == "joined_successfully"
    assert join_body["identity_reused"] is True

    second_res = client.post(
        "/invites/join",
        json={"code": "legacy-invites-package-code"},
        headers=headers,
    )
    assert second_res.status_code == 200, second_res.text
    assert second_res.json()["result_status"] == "already_member"
    assert second_res.json()["gmfn_id"] == join_body["gmfn_id"]

    with SessionLocal() as db:
        user = db.get(User, 2)
        assert db.query(User).count() == 2
        assert user.gmfn_id == join_body["gmfn_id"]
        memberships = db.query(ClanMembership).filter(ClanMembership.user_id == 2).all()
        assert len(memberships) == 1
        assert int(memberships[0].clan_id) == 1
        assert memberships[0].role == "user"


def test_legacy_invites_join_rejects_malformed_code(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        existing_user = User(
            id=2,
            email="malformed-invites-existing@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(existing_user)
        db.commit()

    token = create_access_token({"sub": "malformed-invites-existing@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    for value in (False, 1.5):
        join_res = client.post(
            "/invites/join",
            json={"code": value},
            headers=headers,
        )
        assert join_res.status_code == 422, join_res.text
        assert "code must be text" in join_res.text


def test_public_join_request_rejects_non_text_payload_before_writes(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    res = client.post(
        "/clans/join-requests",
        json={
            "invite_code": 12345,
            "first_name": True,
            "surname": "Nnamani",
            "phone_e164": "+2349071733533",
            "country": {"name": "Nigeria"},
        },
    )
    assert res.status_code == 422, res.text

    with SessionLocal() as db:
        invite = db.get(ClanInvite, 1)
        assert invite is not None
        assert invite.uses == 0
        assert db.query(ClanJoinRequest).count() == 0


def test_join_request_vote_rejects_non_text_reason_before_vote_event(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="malformed-vote-applicant@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    from app.core import auth as auth_core

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth_core.get_current_user] = fake_current_user
    try:
        res = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "neutral",
                "reason_code": 12345,
                "reason_text": True,
            },
            headers={"X-Clan-Id": "1"},
        )
    finally:
        app.dependency_overrides.pop(auth_core.get_current_user, None)

    assert res.status_code == 422, res.text

    with SessionLocal() as db:
        req = db.get(ClanJoinRequest, 1)
        assert req is not None
        assert req.status == "pending"
        assert db.query(clans_route.ClanJoinVote).filter_by(join_request_id=1).count() == 0
        assert (
            db.query(TrustEvent)
            .filter(TrustEvent.event_type == "join_request.vote_recorded")
            .count()
        ) == 0


def test_pending_activation_member_cannot_vote_on_join_request(
    client,
    override_current_user,
):
    _seed_join_context()

    with SessionLocal() as db:
        pending_reviewer = User(
            id=2,
            email="447903165266@pending.gmfn.local",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        applicant = User(
            id=3,
            email="pending@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([pending_reviewer, applicant])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=3,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    from app.core import auth as auth_core

    def fake_current_user():
        return SimpleNamespace(id=2, email="447903165266@pending.gmfn.local", role="user")

    app.dependency_overrides[auth_core.get_current_user] = fake_current_user
    try:
        res = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "approve",
                "reason_code": "know_directly",
                "reason_text": "I know this person directly.",
            },
            headers={"X-Clan-Id": "1"},
        )
    finally:
        app.dependency_overrides.pop(auth_core.get_current_user, None)

    assert res.status_code == 403, res.text
    assert res.json()["detail"] == "Only activated community members can vote"


def test_public_join_request_returns_pending_request_lineage_when_duplicate(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    first = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert first.status_code == 201, first.text
    created = first.json()

    duplicate = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert duplicate.status_code == 409, duplicate.text
    payload = duplicate.json()
    detail = payload.get("detail") or {}

    assert detail["code"] == "pending_request_exists"
    assert detail["protected_continuation_required"] is True
    assert "request_id" not in detail
    assert "status_token" not in detail
    assert "activation_token" not in detail


def test_public_join_request_returns_approved_request_lineage_when_duplicate(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="2349071733533@pending.gmfn.local",
            phone_e164="+2349071733533",
            gmfn_id="GMFN-U-TEST0002",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invite_id=1,
                invited_by_user_id=1,
                status="approved",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    duplicate = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert duplicate.status_code == 409, duplicate.text
    payload = duplicate.json()
    detail = payload.get("detail") or {}

    assert detail["code"] == "approved_request_exists"
    assert detail["protected_continuation_required"] is True
    assert "request_id" not in detail


def test_public_join_request_returns_rejected_request_lineage_when_duplicate(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="2349071733533@pending.gmfn.local",
            phone_e164="+2349071733533",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invite_id=1,
                invited_by_user_id=1,
                status="rejected",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    duplicate = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert duplicate.status_code == 409, duplicate.text
    payload = duplicate.json()
    detail = payload.get("detail") or {}

    assert detail["code"] == "rejected_request_exists"
    assert detail["protected_continuation_required"] is True
    assert "request_id" not in detail


def test_public_join_invite_request_status_finds_existing_request_by_phone(client):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    created = client.post("/clans/join-requests", json=_join_payload("package-code"))

    assert created.status_code == 201, created.text
    request_id = created.json()["request"]["id"]

    status = client.get(
        "/clans/join-invite/request-status"
        "?code=package-code&phone_e164=%2B2349071733533&community_code=GMFN-C-000001"
    )

    assert status.status_code == 410, status.text
    assert status.json()["detail"]["code"] == "public_join_status_lookup_retired"


def test_public_join_invite_request_status_returns_activation_lineage_when_approved(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="2349071733533@pending.gmfn.local",
            phone_e164="+2349071733533",
            gmfn_id="GMFN-U-TEST0001",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="package-code",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invite_id=1,
                invited_by_user_id=1,
                status="approved",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    status = client.get(
        "/clans/join-invite/request-status"
        "?code=package-code&phone_e164=%2B2349071733533&community_code=GMFN-C-000001"
    )

    assert status.status_code == 410, status.text
    assert status.json()["detail"]["code"] == "public_join_status_lookup_retired"

    with SessionLocal() as db:
        refreshed = db.get(ClanJoinRequest, 1)
        assert refreshed is not None
        assert refreshed.activation_delivery_status is None
        assert refreshed.activation_delivered_at is None


def test_direct_join_request_status_does_not_mark_activation_opened_when_approved(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="approved@example.com",
            gmfn_id="GMFN-U-APPROVED1",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        join_request = ClanJoinRequest(
            id=1,
            clan_id=1,
            applicant_user_id=2,
            invited_by_user_id=1,
            status="approved",
            activation_delivery_status="pending",
            created_at=datetime.now(timezone.utc),
        )
        db.add(join_request)
        db.flush()
        issued = issue_activation_grant(
            db,
            user_id=2,
            source_type="join_request",
            join_request_id=1,
        )
        status_token = issued.status_token
        db.commit()

    res = client.get(
        "/clans/join-requests/1/status",
        headers={"X-Join-Status-Token": status_token},
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["status"] == "approved"
    assert data["activation_delivery_status"] == "pending"
    assert data["activation_delivered_at"] is None

    with SessionLocal() as db:
        refreshed = db.get(ClanJoinRequest, 1)
        assert refreshed is not None
        assert refreshed.activation_delivery_status == "pending"
        assert refreshed.activation_delivered_at is None


def test_activation_opened_marker_requires_matching_gsn_id(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="approved@example.com",
            gmfn_id="GMFN-U-APPROVED1",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        join_request = ClanJoinRequest(
            id=1,
            clan_id=1,
            applicant_user_id=2,
            invited_by_user_id=1,
            status="approved",
            activation_delivery_status="pending",
            created_at=datetime.now(timezone.utc),
        )
        db.add(join_request)
        db.flush()
        issued = issue_activation_grant(
            db,
            user_id=2,
            source_type="join_request",
            join_request_id=1,
            authorize_activation=True,
        )
        activation_token = issued.activation_token
        db.commit()

    wrong = client.post(
        "/clans/join-requests/1/activation-opened",
        json={
            "gmfn_id": "GMFN-U-WRONG001",
            "activation_token": activation_token,
        },
    )
    assert wrong.status_code == 404, wrong.text

    res = client.post(
        "/clans/join-requests/1/activation-opened",
        json={
            "gmfn_id": "GSN-U-APPROVED1",
            "activation_token": activation_token,
        },
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["status"] == "approved"
    assert data["gmfn_id"] == "GMFN-U-APPROVED1"
    assert data["activation_delivery_status"] == "opened"
    assert data["activation_delivered_at"] is not None

    with SessionLocal() as db:
        refreshed = db.get(ClanJoinRequest, 1)
        assert refreshed is not None
        assert refreshed.activation_delivery_status == "opened"
        assert refreshed.activation_delivered_at is not None


def test_join_request_status_reports_live_review_counts_and_activated_reviewers(client):
    _seed_join_context()

    with SessionLocal() as db:
        pending_applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        active_reviewer = User(
            id=3,
            email="reviewer@example.com",
            gmfn_id="GMFN-U-REVIEW01",
            hashed_password="hashed",
            role="user",
        )
        pending_placeholder = User(
            id=4,
            email="placeholder@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add_all([pending_applicant, active_reviewer, pending_placeholder])
        db.flush()
        join_request = ClanJoinRequest(
            id=1,
            clan_id=1,
            applicant_user_id=2,
            invited_by_user_id=1,
            status="pending",
            created_at=datetime.now(timezone.utc),
        )
        db.add_all(
            [
                ClanMembership(
                    id=2,
                    clan_id=1,
                    user_id=3,
                    role="user",
                    personal_pool_balance=0,
                ),
                ClanMembership(
                    id=3,
                    clan_id=1,
                    user_id=4,
                    role="user",
                    personal_pool_balance=0,
                ),
                join_request,
            ]
        )
        db.flush()
        issued = issue_activation_grant(
            db,
            user_id=2,
            source_type="join_request",
            join_request_id=1,
        )
        status_token = issued.status_token
        db.commit()

    res = client.get(
        "/clans/join-requests/1/status",
        headers={"X-Join-Status-Token": status_token},
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["status"] == "pending"
    assert data["active_member_count"] == 2
    assert data["active_membership_count"] == 3
    assert data["active_reviewer_count"] == 2
    assert data["required_approvals"] == 1
    assert data["approvals"] == 0
    assert data["rejects"] == 0
    assert isinstance(data["eligible_reviewers"], list)
    assert len(data["eligible_reviewers"]) == 2
    reviewer_ids = {str(item.get("gmfn_id") or "") for item in data["eligible_reviewers"]}
    reviewer_displays = {str(item.get("display") or "") for item in data["eligible_reviewers"]}
    assert "GMFN-U-REVIEW01" in reviewer_ids
    assert "admin@example.com" in reviewer_displays
    assert all(display.strip() for display in reviewer_displays)


def test_list_join_requests_reports_admin_reviewer_override_capability(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    res = client.get("/clans/1/join-requests", headers={"X-Clan-Id": "1"})

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["reviewer_role"] == "admin"
    assert data["reviewer_can_pilot_approve"] is True
    assert len(data["items"]) == 1


def test_list_join_requests_computes_reviewer_eligibility_once(
    client,
    override_clan_ctx_admin,
    monkeypatch,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicants = [
            User(
                id=user_id,
                email=f'pending-{user_id}@example.com',
                hashed_password='PENDING_APPROVAL',
                role='user',
            )
            for user_id in range(2, 5)
        ]
        db.add_all(applicants)
        db.flush()
        db.add_all(
            [
                ClanJoinRequest(
                    id=request_id,
                    clan_id=1,
                    applicant_user_id=request_id + 1,
                    invited_by_user_id=1,
                    status='pending',
                    created_at=datetime.now(timezone.utc),
                )
                for request_id in range(1, 4)
            ]
        )
        db.commit()

    original = clans_route._active_reviewer_memberships
    call_count = 0

    def counted_active_reviewer_memberships(*args, **kwargs):
        nonlocal call_count
        call_count += 1
        return original(*args, **kwargs)

    monkeypatch.setattr(
        clans_route,
        '_active_reviewer_memberships',
        counted_active_reviewer_memberships,
    )

    res = client.get('/clans/1/join-requests', headers={'X-Clan-Id': '1'})

    assert res.status_code == 200, res.text
    assert len(res.json()['items']) == 3
    assert call_count == 1


def test_admin_can_pilot_approve_join_request_without_waiting_for_threshold(
    client,
    override_clan_ctx_admin,
    override_current_user,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="hashed",
            role="user",
        )
        reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([applicant, reviewer])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=3,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["pilot_override"] is True
    assert data["approved_now"] is True
    assert data["approval_result"]["status"] == "approved"
    assert data["approval_result"]["gmfn_id"].startswith("GMFN-U-")
    assert data["approval_result"]["legacy_recovery_required"] is True
    assert data["approval_result"]["activation_delivery_status"] == "recovery_required"

    with SessionLocal() as db:
        req = db.get(ClanJoinRequest, 1)
        applicant = db.get(User, 2)
        votes = (
            db.query(clans_route.ClanJoinVote)
            .filter(clans_route.ClanJoinVote.join_request_id == 1)
            .all()
        )
        membership = (
            db.query(ClanMembership)
            .filter(
                ClanMembership.clan_id == 1,
                ClanMembership.user_id == 2,
                ClanMembership.left_at.is_(None),
            )
            .first()
        )

        assert req is not None
        assert req.status == "approved"
        assert applicant is not None
        assert applicant.gmfn_id is not None
        assert membership is not None
        assert len(votes) == 1
        assert votes[0].vote == "approve"

        approval_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == "approval_success",
            )
            .order_by(Notification.id.desc())
            .first()
        )

        assert approval_notice is not None
        assert approval_notice.action_url == "/login?force=1"


def test_strict_qr_policy_requires_multi_reviewer_due_process(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="hashed",
            role="user",
        )
        reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([applicant, reviewer])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=3,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="strict-code",
                qr_policy_key="strict_entry",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invite_id=1,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    pilot_res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert pilot_res.status_code == 409, pilot_res.text
    pilot_detail = pilot_res.json()["detail"]
    assert pilot_detail["code"] == "qr_policy_requires_standard_review"
    assert pilot_detail["qr_policy_key"] == "strict_entry"
    assert pilot_detail["required_approvals"] == 2

    def fake_admin_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            hashed_password="hashed",
            role="admin",
        )

    def fake_reviewer_user():
        return SimpleNamespace(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )

    try:
        app.dependency_overrides[auth.get_current_user] = fake_admin_user
        first_vote = client.post(
            "/clans/1/join-requests/1/vote",
            json={"vote": "approve", "reason_code": "known_member"},
        )
        assert first_vote.status_code == 200, first_vote.text
        first_data = first_vote.json()
        assert first_data["approved_now"] is False
        assert first_data["request"]["status"] == "pending"
        assert first_data["request"]["required_approvals"] == 2
        assert first_data["request"]["base_required_approvals"] == 1
        assert first_data["request"]["qr_policy_required_approval_floor"] == 2
        assert first_data["request"]["qr_policy_review_guardrail"]["pilot_override_blocked"] is True

        app.dependency_overrides[auth.get_current_user] = fake_reviewer_user
        second_vote = client.post(
            "/clans/1/join-requests/1/vote",
            json={"vote": "approve", "reason_code": "known_member"},
        )
        assert second_vote.status_code == 200, second_vote.text
        second_data = second_vote.json()
        assert second_data["approved_now"] is True
        assert second_data["approval_result"]["status"] == "approved"
        assert second_data["request"]["status"] == "approved"
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)


def test_market_qr_policy_requires_market_check_reason_before_approval(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="market-applicant@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="market-code",
                qr_policy_key="market_access",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invite_id=1,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    pilot_res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert pilot_res.status_code == 409, pilot_res.text
    pilot_detail = pilot_res.json()["detail"]
    assert pilot_detail["code"] == "qr_policy_requires_standard_review"
    assert pilot_detail["qr_policy_key"] == "market_access"
    assert pilot_detail["qr_policy_review_guardrail"]["pilot_override_blocked"] is True

    def fake_admin_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            hashed_password="hashed",
            role="admin",
        )

    try:
        app.dependency_overrides[auth.get_current_user] = fake_admin_user
        blocked_vote = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "approve",
                "reason_code": "know_directly",
                "reason_text": "I know this person directly.",
            },
        )
        assert blocked_vote.status_code == 422, blocked_vote.text
        blocked_detail = blocked_vote.json()["detail"]
        assert blocked_detail["code"] == "market_access_approval_check_required"
        assert blocked_detail["qr_policy_key"] == "market_access"
        assert "market_dues_or_permit_checked" in blocked_detail["allowed_reason_codes"]

        with SessionLocal() as db:
            assert db.query(clans_route.ClanJoinVote).filter_by(join_request_id=1).count() == 0
            req = db.get(ClanJoinRequest, 1)
            assert req is not None
            assert req.status == "pending"

        approved_vote = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "approve",
                "reason_code": "market_dues_or_permit_checked",
                "reason_text": "I checked dues, stall, shop, permit, or organiser records.",
            },
        )
        assert approved_vote.status_code == 200, approved_vote.text
        approved_data = approved_vote.json()
        assert approved_data["approved_now"] is True
        assert approved_data["approval_result"]["status"] == "approved"
        assert approved_data["request"]["status"] == "approved"
        assert approved_data["request"]["qr_policy_key"] == "market_access"
        assert (
            approved_data["request"]["qr_policy_review_guardrail"][
                "requires_payment_or_permit_check"
            ]
            is True
        )
    finally:
        app.dependency_overrides.pop(auth.get_current_user, None)


def test_approving_existing_member_join_request_does_not_create_activation(
    client,
    override_clan_ctx_admin,
    override_current_user,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="existing-approved@example.com",
            phone_e164="+2348000000005",
            gmfn_id="GMFN-U-APPROVED-EXISTING",
            hashed_password="hashed",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                activation_delivery_status="not_required",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.add(
            Notification(
                id=1,
                user_id=1,
                kind="approval_request",
                title="Pending join request",
                message="An existing member is waiting for community review.",
                action_url=(
                    "/app/community/1/join-requests"
                    "?request_id=1&community_code=GMFN-C-000001"
                ),
                action_label="Review",
                is_read=False,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )

    assert res.status_code == 200, res.text
    approval = res.json()["approval_result"]
    assert approval["status"] == "approved"
    assert approval["user_id"] == 2
    assert approval["gmfn_id"] == "GMFN-U-APPROVED-EXISTING"
    assert approval["existing_identity"] is True
    assert approval["identity_reused"] is True
    assert approval["activation_required"] is False
    assert approval["activation_link"] is None
    assert approval["activation_path"] is None
    assert approval["activation_delivery_status"] == "not_required"

    status_res = client.get("/clans/join-requests/1/status")
    assert status_res.status_code == 404, status_res.text

    with SessionLocal() as db:
        applicant = db.get(User, 2)
        request = db.get(ClanJoinRequest, 1)
        review_notice = db.get(Notification, 1)
        membership = (
            db.query(ClanMembership)
            .filter(ClanMembership.clan_id == 1, ClanMembership.user_id == 2)
            .first()
        )
        assert applicant is not None
        assert applicant.gmfn_id == "GMFN-U-APPROVED-EXISTING"
        assert request is not None
        assert request.activation_delivery_status == "not_required"
        assert review_notice is not None
        assert review_notice.is_read is True
        assert review_notice.read_at is not None
        assert membership is not None


def test_vote_on_completed_join_request_does_not_record_new_vote(client):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="already-approved@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="approved",
                created_at=datetime.now(timezone.utc),
                decided_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    from app.core import auth as auth_core

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth_core.get_current_user] = fake_current_user
    try:
        res = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "approve",
                "reason_code": "know_directly",
                "reason_text": "I know this person directly.",
            },
            headers={"X-Clan-Id": "1"},
        )
    finally:
        app.dependency_overrides.pop(auth_core.get_current_user, None)

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["status_already_final"] is True
    assert data["approved_now"] is False
    assert data["rejected_now"] is False
    assert data["request"]["status"] == "approved"
    assert "No new vote was recorded" in data["message"]

    with SessionLocal() as db:
        votes = db.query(clans_route.ClanJoinVote).filter_by(join_request_id=1).all()
        assert votes == []


def test_pilot_approve_completed_join_request_does_not_record_new_vote(
    client,
    override_clan_ctx_admin,
    override_current_user,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pilot-already-approved@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="approved",
                created_at=datetime.now(timezone.utc),
                decided_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["pilot_override"] is True
    assert data["status_already_final"] is True
    assert data["approved_now"] is False
    assert data["request"]["status"] == "approved"
    assert "Admin override was not applied again" in data["message"]

    with SessionLocal() as db:
        votes = db.query(clans_route.ClanJoinVote).filter_by(join_request_id=1).all()
        assert votes == []


def test_activate_approved_member_rejects_historical_request_without_credential(
    client,
    override_clan_ctx_admin,
    override_current_user,
):
    os.environ["GMFN_SECRET_KEY"] = "pytest-secret"
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="pending@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
            phone_e164="+2348012345678",
        )
        reviewer = User(
            id=3,
            email="reviewer@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([applicant, reviewer])
        db.flush()
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=3,
                role="user",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    approve_res = client.post(
        "/clans/1/join-requests/1/pilot-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert approve_res.status_code == 200, approve_res.text

    activate_res = client.post(
        "/auth/activate-approved-member",
        json={
            "request_id": "1",
            "password": "secret123",
            "confirm_password": "secret123",
        },
    )
    assert activate_res.status_code == 422, activate_res.text

    with SessionLocal() as db:
        applicant = db.get(User, 2)
        join_request = db.get(ClanJoinRequest, 1)
        assert applicant is not None
        assert applicant.hashed_password == "PENDING_APPROVAL"
        assert join_request is not None
        assert join_request.activation_delivery_status == "recovery_required"


def test_activated_reviewer_reject_vote_reaches_rejected_state_and_notifies_applicant(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="silvia@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    from app.core import auth as auth_core

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth_core.get_current_user] = fake_current_user
    try:
        res = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "reject",
                "reason_code": "community_concern",
                "reason_text": "I have a community concern.",
            },
            headers={"X-Clan-Id": "1"},
        )
    finally:
        app.dependency_overrides.pop(auth_core.get_current_user, None)

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["approved_now"] is False
    assert data["rejected_now"] is True
    assert data["rejection_result"]["status"] == "rejected"
    assert data["rejection_result"]["approval_path"] == "/join-approval/1"

    with SessionLocal() as db:
        req = db.get(ClanJoinRequest, 1)
        rejection_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == "approval_rejected",
            )
            .order_by(Notification.id.desc())
            .first()
        )

        assert req is not None
        assert req.status == "rejected"
        assert req.decided_at is not None
        assert rejection_notice is not None
        assert rejection_notice.action_url == "/join-approval/1"

    status_res = client.get("/clans/join-requests/1/status")
    assert status_res.status_code == 404, status_res.text


def test_activated_reviewer_neutral_vote_records_reason_without_final_decision(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        applicant = User(
            id=2,
            email="neutral-applicant@example.com",
            hashed_password="PENDING_APPROVAL",
            role="user",
        )
        db.add(applicant)
        db.flush()
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=2,
                invited_by_user_id=1,
                status="pending",
                created_at=datetime.now(timezone.utc),
            )
        )
        db.add(
            Notification(
                id=1,
                user_id=1,
                kind="approval_request",
                title="Pending join request",
                message="A member is waiting for community review.",
                action_url=(
                    "/app/community/1/join-requests"
                    "?request_id=1&community_code=GMFN-C-000001"
                ),
                action_label="Review",
                is_read=False,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    from app.core import auth as auth_core

    def fake_current_user():
        return SimpleNamespace(
            id=1,
            email="admin@example.com",
            role="admin",
            hashed_password="hashed",
        )

    app.dependency_overrides[auth_core.get_current_user] = fake_current_user
    try:
        res = client.post(
            "/clans/1/join-requests/1/vote",
            json={
                "vote": "neutral",
                "reason_code": "do_not_know_enough",
                "reason_text": "I do not know this person well enough to decide.",
            },
            headers={"X-Clan-Id": "1"},
        )
    finally:
        app.dependency_overrides.pop(auth_core.get_current_user, None)

    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["approved_now"] is False
    assert data["rejected_now"] is False
    assert data["request"]["status"] == "pending"
    assert data["request"]["neutrals"] == 1
    assert data["request"]["total_votes"] == 1

    with SessionLocal() as db:
        req = db.get(ClanJoinRequest, 1)
        vote = db.query(clans_route.ClanJoinVote).filter_by(join_request_id=1).one()
        review_notice = db.get(Notification, 1)
        event = (
            db.query(TrustEvent)
            .filter(TrustEvent.event_type == "join_request.vote_recorded")
            .order_by(TrustEvent.id.desc())
            .first()
        )

        assert req is not None
        assert req.status == "pending"
        assert vote.vote == "neutral"
        assert review_notice is not None
        assert review_notice.is_read is True
        assert review_notice.read_at is not None
        assert event is not None
        meta = json.loads(event.meta_json or "{}")
        assert meta["vote"] == "neutral"
        assert meta["reason_code"] == "do_not_know_enough"
        assert meta["reason_text"] == "I do not know this person well enough to decide."


def test_public_join_request_rejects_short_lived_invite_after_daily_pilot_window(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="old-short-lived-package",
                is_active=True,
                max_uses=3,
                uses=0,
                created_at=now - timedelta(hours=26),
                expires_at=now - timedelta(hours=25),
            )
        )
        db.commit()

    res = client.post("/clans/join-requests", json=_join_payload("old-short-lived-package"))

    assert res.status_code == 400, res.text
    assert res.json()["detail"] == "Invitation has expired"


def test_active_community_qr_ignores_legacy_expiry_but_personal_invites_do_not(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="legacy-expired-community-qr",
                qr_policy_key="reviewed_access",
                is_active=True,
                max_uses=0,
                uses=0,
                created_at=now - timedelta(days=8),
                expires_at=now - timedelta(days=1),
            )
        )
        db.commit()

    preview_res = client.get(
        "/clans/join-invite/preview?code=legacy-expired-community-qr"
    )
    assert preview_res.status_code == 200, preview_res.text
    preview = preview_res.json()
    assert preview["valid"] is True
    assert preview["status"] == "ready"
    assert preview["expires_at"] is None

    join_res = client.post(
        "/clans/join-requests",
        json=_join_payload("legacy-expired-community-qr"),
    )
    assert join_res.status_code == 201, join_res.text
    assert join_res.json()["result_status"] == "pending_request_created"


def test_public_join_request_still_accepts_legacy_community_invite_code(client):
    _seed_join_context(invite_code="legacy-code")

    res = client.post("/clans/join-requests", json=_join_payload("legacy-code"))

    assert res.status_code == 201, res.text
    data = res.json()
    assert data["ok"] is True
    assert data["request"]["invite_id"] is None
    assert data["lineage"]["invited_by_user_id"] == 1

    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        assert clan is not None
        assert clan.invite_uses == 1


def test_create_invite_route_refreshes_without_retiring_older_live_invites(
    client,
):
    _seed_join_context()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="admin", clan_id=1, user_id=1)
        current_user = SimpleNamespace(id=1, email="admin@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        first = client.post("/clans/1/invite")
        assert first.status_code == 200, first.text
        first_data = first.json()
        first_code = first_data["invite_code"]
        assert first_data["retired_live_invites"] == 0

        second = client.post("/clans/1/invite")
        assert second.status_code == 200, second.text
        second_data = second.json()
        second_code = second_data["invite_code"]

        assert second_code != first_code
        assert second_data["retired_live_invites"] == 0

        with SessionLocal() as db:
            invites = (
                db.query(ClanInvite)
                .filter(ClanInvite.clan_id == 1)
                .order_by(ClanInvite.created_at.asc(), ClanInvite.id.asc())
                .all()
            )

            assert len(invites) == 2
            assert invites[0].code == first_code
            assert invites[0].is_active is True
            assert invites[0].revoked_at is None
            assert invites[1].code == second_code
            assert invites[1].is_active is True
            assert invites[1].revoked_at is None
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_create_invite_route_records_relationship_evidence_in_trust_event(
    client,
):
    _seed_join_context()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="admin", clan_id=1, user_id=1)
        current_user = SimpleNamespace(id=1, email="admin@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        res = client.post(
            "/clans/1/invite",
            json={
                "relationship_evidence": {
                    "evidence_source": "first_circle",
                    "invitation_context": "trusted_community_invite",
                    "relationship_type": "supplier",
                    "known_duration": "over_5_years",
                    "confidence_level": "known_through_trade",
                    "relationship_context": "We trade every market week.",
                    "first_circle_role": "trader",
                    "first_circle_ready_count": 3,
                    "first_circle_selected_count": 4,
                }
            },
        )

        assert res.status_code == 200, res.text
        invite_code = res.json()["invite_code"]

        with SessionLocal() as db:
            event = (
                db.query(TrustEvent)
                .filter(TrustEvent.event_type == "invite_created")
                .order_by(TrustEvent.id.desc())
                .first()
            )
            assert event is not None

            meta = json.loads(event.meta_json or "{}")
            assert meta["invite_code"] == invite_code
            evidence = meta["relationship_evidence"]
            assert evidence["evidence_source"] == "first_circle"
            assert evidence["relationship_type"] == "supplier"
            assert evidence["known_duration"] == "over_5_years"
            assert evidence["confidence_level"] == "known_through_trade"
            assert evidence["relationship_context"] == "We trade every market week."
            assert evidence["first_circle_ready_count"] == 3
            assert evidence["first_circle_selected_count"] == 4
            assert "private phone numbers" in evidence["privacy_note"]
            assert "relationship statement" in meta["trust_record_note"]
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_invites_create_route_rejects_malformed_relationship_evidence(
    client,
):
    _seed_join_context()

    token = create_access_token({"sub": "admin@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    for value, expected in (
        (True, "max_uses must be an integer"),
        (1.5, "max_uses must be an integer"),
    ):
        res = client.post(
            "/invites/clans/1",
            json={"max_uses": value},
            headers=headers,
        )
        assert res.status_code == 422, res.text
        assert expected in res.text

    for field_name in (
        "evidence_source",
        "invitation_context",
        "relationship_type",
        "known_duration",
        "confidence_level",
        "relationship_context",
        "first_circle_role",
    ):
        payload = {
            "relationship_evidence": {
                "evidence_source": "first_circle",
                field_name: False,
            }
        }
        res = client.post("/invites/clans/1", json=payload, headers=headers)
        assert res.status_code == 422, (field_name, res.text)
        assert f"{field_name} must be text" in res.text

        payload["relationship_evidence"][field_name] = 1.5
        res = client.post("/invites/clans/1", json=payload, headers=headers)
        assert res.status_code == 422, (field_name, res.text)
        assert f"{field_name} must be text" in res.text

    for field_name in ("first_circle_ready_count", "first_circle_selected_count"):
        payload = {
            "relationship_evidence": {
                "evidence_source": "first_circle",
                field_name: True,
            }
        }
        res = client.post("/invites/clans/1", json=payload, headers=headers)
        assert res.status_code == 422, (field_name, res.text)
        assert f"{field_name} must be an integer" in res.text

        payload["relationship_evidence"][field_name] = 1.5
        res = client.post("/invites/clans/1", json=payload, headers=headers)
        assert res.status_code == 422, (field_name, res.text)
        assert f"{field_name} must be an integer" in res.text

def test_qr_invite_routes_reject_unknown_policy_keys(client):
    _seed_join_context()

    token = create_access_token({"sub": "admin@example.com"})
    headers = {"Authorization": f"Bearer {token}"}

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="admin", clan_id=1, user_id=1)
        current_user = SimpleNamespace(id=1, email="admin@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        app_invite_res = client.post(
            "/invites/clans/1",
            json={"qr_policy_key": "market-place"},
            headers=headers,
        )
        assert app_invite_res.status_code == 422, app_invite_res.text
        assert "Invalid QR entry policy" in app_invite_res.text

        community_invite_res = client.post(
            "/clans/1/invite",
            json={"qr_policy_key": "market-place"},
        )
        assert community_invite_res.status_code == 422, community_invite_res.text
        assert "Invalid QR entry policy" in community_invite_res.text

        invite_link_res = client.get(
            "/clans/1/invite-link?qr_policy_key=market-place"
        )
        assert invite_link_res.status_code == 422, invite_link_res.text
        assert "Invalid QR entry policy" in invite_link_res.text

        with SessionLocal() as db:
            assert db.query(ClanInvite).count() == 0
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)

def test_member_can_read_existing_marketplace_join_link_without_refresh_power(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(User(id=2, email="member@example.com", hashed_password="hashed"))
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="member",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="admin-prepared-code",
                is_active=True,
                max_uses=20,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="member", clan_id=1, user_id=2)
        current_user = SimpleNamespace(id=2, email="member@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        res = client.get("/clans/1/invite-link")
        assert res.status_code == 200, res.text
        data = res.json()

        assert data["invite_status"] == "ready"
        assert data["invite_code"] == "admin-prepared-code"
        assert data["invite_link"].endswith("/start/join/admin-prepared-code")
        assert "?" not in data["invite_link"]
        assert data["can_refresh_invite"] is True
        assert data["requires_admin_refresh"] is False
        assert data["invited_by_user_id"] == 1
        assert "community review" in data["message"]
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_member_get_invite_link_without_live_invite_auto_prepares_shareable_link(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(User(id=2, email="member-auto-link@example.com", hashed_password="hashed"))
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="member",
                personal_pool_balance=0,
            )
        )
        db.commit()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="member", clan_id=1, user_id=2)
        current_user = SimpleNamespace(id=2, email="member@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        res = client.get("/clans/1/invite-link?qr_policy_key=market_access")
        assert res.status_code == 200, res.text
        data = res.json()

        assert data["invite_status"] == "ready"
        assert data["can_refresh_invite"] is True
        assert data["requires_admin_refresh"] is False
        assert "Any active member may share it" in data["message"]
        assert data["invite_link"]
        assert data["qr_policy_key"] == "market_access"
        assert data["invite_expires_at"] is None
        assert data["invite_link"].endswith(f"/start/join/{data['invite_code']}")
        assert "?" not in data["invite_link"]
        assert data["retired_qr_policy_invites"] == 0
        invite_lines = data["invite_text"].splitlines()
        assert len(invite_lines) == 3
        assert invite_lines[0].endswith("invited you to join Aberdeen City ICA on GSN.")
        assert invite_lines[1] == "Open to request access. Approval is required."
        assert invite_lines[2] == data["invite_link"]
        assert data["invited_by_user_id"] == 2

        with SessionLocal() as db:
            invite = db.query(ClanInvite).filter(ClanInvite.clan_id == 1).one()
            assert invite.created_by_user_id == 2
            assert invite.qr_policy_key == "market_access"
            assert invite.max_uses == 0
            assert invite.expires_at is None
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_member_get_invite_link_retires_old_qr_policy_invites(client):
    _seed_join_context()
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="member-qr-policy-refresh@example.com",
                hashed_password="hashed",
            )
        )
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="member",
                personal_pool_balance=0,
            )
        )
        db.add(
            ClanInvite(
                id=1,
                clan_id=1,
                created_by_user_id=1,
                code="old-open-qr-code",
                qr_policy_key="open_growth",
                is_active=True,
                max_uses=0,
                uses=0,
                created_at=now - timedelta(minutes=10),
                expires_at=now + timedelta(days=7),
            )
        )
        db.add(
            ClanInvite(
                id=2,
                clan_id=1,
                created_by_user_id=1,
                code="ordinary-live-code",
                qr_policy_key=None,
                is_active=True,
                max_uses=0,
                uses=0,
                created_at=now - timedelta(minutes=5),
                expires_at=now + timedelta(days=7),
            )
        )
        db.commit()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="member", clan_id=1, user_id=2)
        current_user = SimpleNamespace(id=2, email="member@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        res = client.get("/clans/1/invite-link?qr_policy_key=strict_entry")
        assert res.status_code == 200, res.text
        data = res.json()
        new_code = data["invite_code"]

        assert data["invite_status"] == "ready"
        assert data["qr_policy_key"] == "strict_entry"
        assert data["invite_link"].endswith(f"/start/join/{new_code}")
        assert "?" not in data["invite_link"]
        assert data["retired_qr_policy_invites"] == 1
        assert new_code != "old-open-qr-code"
        invite_lines = data["invite_text"].splitlines()
        assert len(invite_lines) == 3
        assert invite_lines[0].endswith("invited you to join Aberdeen City ICA on GSN.")
        assert invite_lines[1] == "Open to request access. Approval is required."
        assert invite_lines[2] == data["invite_link"]

        with SessionLocal() as db:
            invites = (
                db.query(ClanInvite)
                .filter(ClanInvite.clan_id == 1)
                .order_by(ClanInvite.created_at.asc(), ClanInvite.id.asc())
                .all()
            )

            assert len(invites) == 3
            assert invites[0].code == "old-open-qr-code"
            assert invites[0].qr_policy_key == "open_growth"
            assert invites[0].is_active is False
            assert invites[0].revoked_at is not None
            assert invites[1].code == "ordinary-live-code"
            assert invites[1].qr_policy_key is None
            assert invites[1].is_active is True
            assert invites[1].revoked_at is None
            assert invites[2].code == new_code
            assert invites[2].qr_policy_key == "strict_entry"
            assert invites[2].is_active is True
            assert invites[2].revoked_at is None

        preview_res = client.get(
            "/clans/join-invite/preview?code=old-open-qr-code&community_code=GMFN-C-000001"
        )
        assert preview_res.status_code == 200, preview_res.text
        preview = preview_res.json()
        assert preview["valid"] is True
        assert preview["status"] == "ready"
        assert preview["invite_code"] == new_code
        assert preview["qr_policy_key"] == "strict_entry"
        assert "newer live invitation" in preview["message"].lower()
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)

def test_invite_settings_patch_rejects_malformed_controls_before_policy_update(
    client,
):
    _seed_join_context()

    original_expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        assert clan is not None
        clan.invite_code = "stable-invite-policy-code"
        clan.invite_max_uses = 3
        clan.invite_uses = 2
        clan.invite_created_at = datetime.now(timezone.utc)
        clan.invite_expires_at = original_expires_at
        db.commit()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="admin", clan_id=1, user_id=1)
        current_user = SimpleNamespace(id=1, email="admin@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        for payload, expected in (
            ({"days": True}, "days must be an integer"),
            ({"days": 1.5}, "days must be an integer"),
            ({"max_uses": False}, "max_uses must be an integer"),
            ({"max_uses": 1.5}, "max_uses must be an integer"),
            ({"rotate": "true"}, "rotate must be a boolean"),
            ({"rotate": 1}, "rotate must be a boolean"),
        ):
            res = client.patch("/clans/1/invite/settings", json=payload)
            assert res.status_code == 422, (payload, res.text)
            assert expected in res.text

        with SessionLocal() as db:
            clan = db.get(Clan, 1)
            assert clan is not None
            assert clan.invite_code == "stable-invite-policy-code"
            assert clan.invite_max_uses == 3
            assert clan.invite_uses == 2
            assert clan.invite_expires_at == original_expires_at.replace(tzinfo=None)
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_member_can_refresh_marketplace_join_link_without_usage_quota(
    client,
):
    _seed_join_context()

    with SessionLocal() as db:
        db.add(User(id=2, email="member-refresh-link@example.com", hashed_password="hashed"))
        db.add(
            ClanMembership(
                id=2,
                clan_id=1,
                user_id=2,
                role="member",
                personal_pool_balance=0,
            )
        )
        db.commit()

    def fake_clan_ctx():
        clan = SimpleNamespace(
            id=1,
            name="Aberdeen City ICA",
            marketplace_name="Aberdeen city marketplace",
        )
        membership = SimpleNamespace(role="member", clan_id=1, user_id=2)
        current_user = SimpleNamespace(id=2, email="member@example.com")
        return clan, membership, current_user

    app.dependency_overrides[clan_auth.get_current_clan_membership] = fake_clan_ctx

    try:
        refresh_res = client.post("/clans/1/invite")
        assert refresh_res.status_code == 200, refresh_res.text
        assert refresh_res.json()["max_uses"] is None

        policy_res = client.get("/clans/1/invite-link?max_uses=10")
        assert policy_res.status_code == 200, policy_res.text
        assert policy_res.json()["invite_max_uses"] is None
    finally:
        app.dependency_overrides.pop(clan_auth.get_current_clan_membership, None)


def test_instant_invite_acceptance_creates_membership_and_closes_single_use_link(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        clan.admission_mode = "instant_invite"
        clan.voting_admin_override = False
        db.commit()

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert invite_res.status_code == 200, invite_res.text
    invite = invite_res.json()
    assert invite["admission_mode"] == "instant_invite"
    assert invite["invite_text"].splitlines()[1] == "Open to join."
    assert len(invite["invite_text"].splitlines()) == 3
    assert invite["max_uses"] == 1

    join_res = client.post(
        "/clans/join-requests",
        json=_join_payload(invite["invite_code"]),
    )
    assert join_res.status_code == 201, join_res.text
    joined = join_res.json()
    assert joined["result_status"] == "instant_invite_accepted"
    assert joined["status"] == "approved"
    assert joined["admission_mode"] == "instant_invite"
    assert joined["activation_required"] is True
    assert joined["activation_path"]
    assert "membership only" in joined["membership_truth_boundary"].lower()

    with SessionLocal() as db:
        request_row = db.get(ClanJoinRequest, int(joined["request_id"]))
        link_row = db.query(ClanInvite).filter_by(code=invite["invite_code"]).one()
        membership = (
            db.query(ClanMembership)
            .filter_by(clan_id=1, user_id=int(joined["user_id"]))
            .one()
        )
        assert request_row.status == "approved"
        assert membership.left_at is None
        assert link_row.uses == 1
        assert link_row.is_active is False
        inviter_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 1,
                Notification.kind == "community.invite.accepted",
            )
            .one()
        )
        assert inviter_notice.action_url == "/app/community/1?join_request_id=1"
        assert "joined Aberdeen City ICA through your invite" in inviter_notice.message

    second_payload = _join_payload(invite["invite_code"])
    second_payload["first_name"] = "Chidinma"
    second_payload["surname"] = "Okafor"
    second_payload["phone_e164"] = "+2348077000099"
    second_payload["date_of_birth"] = "1991-08-14"
    second_payload["birth_place"] = "Enugu"
    second_payload["residential_area"] = "New Haven, Enugu"
    second_payload["business_name"] = "Workshop Services"
    reuse_res = client.post("/clans/join-requests", json=second_payload)
    assert reuse_res.status_code == 400
    assert "no longer active" in reuse_res.text.lower()

    fresh_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert fresh_res.status_code == 200, fresh_res.text
    preview_old_res = client.get(
        f"/clans/join-invite/preview?code={invite['invite_code']}"
    )
    assert preview_old_res.status_code == 200, preview_old_res.text
    preview_old = preview_old_res.json()
    assert preview_old["valid"] is False
    assert preview_old["status"] == "inactive"
    assert preview_old["invite_code"] == invite["invite_code"]


def test_invite_acceptance_notification_is_idempotent_and_request_scoped():
    _seed_join_context()

    with SessionLocal() as db:
        inviter = User(
            id=2,
            email="inviter@example.com",
            hashed_password="hashed",
            role="user",
        )
        applicant = User(
            id=3,
            email="applicant@example.com",
            hashed_password="hashed",
            role="user",
        )
        db.add_all([inviter, applicant])
        db.flush()
        db.add(
            ClanInvite(
                id=9,
                clan_id=1,
                created_by_user_id=2,
                code="accepted-notification-code",
                is_active=False,
                max_uses=1,
                uses=1,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.add(
            ClanJoinRequest(
                id=1,
                clan_id=1,
                applicant_user_id=3,
                invite_id=9,
                invited_by_user_id=2,
                status="approved",
                request_source="invite",
                created_at=datetime.now(timezone.utc),
                decided_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

        first = clans_route._ensure_invite_acceptance_notification(
            db,
            join_request=db.get(ClanJoinRequest, 1),
            commit=True,
            refresh=True,
        )
        second = clans_route._ensure_invite_acceptance_notification(
            db,
            join_request=db.get(ClanJoinRequest, 1),
            commit=True,
            refresh=True,
        )

        assert first is not None
        assert second is not None
        assert second.id == first.id
        notices = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == "community.invite.accepted",
            )
            .all()
        )
        assert len(notices) == 1
        assert notices[0].action_url == "/app/community/1?join_request_id=1"


def test_admin_reapproval_repairs_missing_invite_acceptance_notification(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    with SessionLocal() as db:
        db.add(
            ClanInvite(
                clan_id=1,
                created_by_user_id=1,
                code="old-reviewed-link-for-repair",
                is_active=True,
                max_uses=0,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()
    policy_res = client.patch(
        "/clans/1/admission-policy",
        json={
            "admission_mode": "community_vote",
            "voting_admin_override": True,
        },
        headers={"X-Clan-Id": "1"},
    )
    assert policy_res.status_code == 200, policy_res.text

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert invite_res.status_code == 200, invite_res.text
    join_res = client.post(
        "/clans/join-requests",
        json=_join_payload(invite_res.json()["invite_code"]),
    )
    assert join_res.status_code == 201, join_res.text
    request_id = int(join_res.json()["request"]["id"])
    approve_res = client.post(
        f"/clans/1/join-requests/{request_id}/admin-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert approve_res.status_code == 200, approve_res.text

    with SessionLocal() as db:
        db.query(Notification).filter(
            Notification.user_id == 1,
            Notification.kind == "community.invite.accepted",
        ).delete(synchronize_session=False)
        db.commit()

    repeat_res = client.post(
        f"/clans/1/join-requests/{request_id}/admin-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert repeat_res.status_code == 200, repeat_res.text
    assert repeat_res.json()["status_already_final"] is True

    with SessionLocal() as db:
        repaired = (
            db.query(Notification)
            .filter(
                Notification.user_id == 1,
                Notification.kind == "community.invite.accepted",
            )
            .all()
        )
        assert len(repaired) == 1
        assert repaired[0].action_url == (
            f"/app/community/1?join_request_id={request_id}"
        )


def test_instant_invite_accepts_one_part_name_and_returns_activation_handoff(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        clan.admission_mode = "instant_invite"
        clan.voting_admin_override = False
        db.commit()

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert invite_res.status_code == 200, invite_res.text

    payload = _join_payload(invite_res.json()["invite_code"])
    payload["first_name"] = "Naomi"
    payload.pop("surname")

    join_res = client.post("/clans/join-requests", json=payload)
    assert join_res.status_code == 201, join_res.text
    joined = join_res.json()
    assert joined["result_status"] == "instant_invite_accepted"
    assert joined["status"] == "approved"
    assert joined["gmfn_id"]
    assert joined["activation_required"] is True
    assert joined["activation_path"].startswith("/activate-membership?")
    assert joined["activation_token"]

    with SessionLocal() as db:
        applicant = db.get(User, int(joined["user_id"]))
        assert applicant is not None
        assert applicant.display_name == "Naomi"


def test_open_marketplace_qr_is_non_expiring_and_unlimited(client, override_clan_ctx_admin):
    _seed_join_context()
    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        clan.admission_mode = "instant_invite"
        clan.voting_admin_override = False
        db.commit()

    response = client.get(
        "/clans/1/invite-link?qr_policy_key=open_marketplace",
        headers={"X-Clan-Id": "1"},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["qr_policy_key"] == "open_marketplace"
    assert data["reusable_community_qr"] is True
    assert data["instant_join"] is True
    assert data["invite_expires_at"] is None
    assert data["invite_max_uses"] is None
    assert "joins immediately" in data["message"]

    with SessionLocal() as db:
        invite = db.query(ClanInvite).filter_by(clan_id=1).one()
        assert invite.qr_policy_key == "open_marketplace"
        assert invite.expires_at is None
        assert invite.max_uses == 0

def test_instant_community_qr_is_reusable_and_routes_each_member_to_activation(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    with SessionLocal() as db:
        clan = db.get(Clan, 1)
        clan.admission_mode = "instant_invite"
        clan.voting_admin_override = False
        db.commit()

    invite_res = client.get(
        "/clans/1/invite-link?qr_policy_key=reviewed_access",
        headers={"X-Clan-Id": "1"},
    )
    assert invite_res.status_code == 200, invite_res.text
    invite = invite_res.json()
    assert invite["admission_mode"] == "instant_invite"
    assert invite["reusable_community_qr"] is True
    assert invite["invite_max_uses"] is None

    first_res = client.post(
        "/clans/join-requests",
        json=_join_payload(invite["invite_code"]),
    )
    assert first_res.status_code == 201, first_res.text
    first = first_res.json()
    assert first["result_status"] == "instant_invite_accepted"
    assert first["status"] == "approved"
    assert first["activation_required"] is True
    assert first["activation_path"].startswith("/activate-membership?")

    second_payload = _join_payload(invite["invite_code"])
    second_payload["first_name"] = "Chidinma"
    second_payload["surname"] = "Okafor"
    second_payload["phone_e164"] = "+2348077000099"
    second_payload["date_of_birth"] = "1991-08-14"
    second_payload["birth_place"] = "Enugu"
    second_payload["residential_area"] = "New Haven, Enugu"
    second_payload["business_name"] = "Workshop Services"
    second_res = client.post("/clans/join-requests", json=second_payload)
    assert second_res.status_code == 201, second_res.text
    second = second_res.json()
    assert second["result_status"] == "instant_invite_accepted"
    assert second["status"] == "approved"
    assert second["activation_required"] is True
    assert second["activation_path"].startswith("/activate-membership?")
    assert second["gmfn_id"] != first["gmfn_id"]

    with SessionLocal() as db:
        link_row = db.query(ClanInvite).filter_by(code=invite["invite_code"]).one()
        assert link_row.uses == 2
        assert link_row.max_uses == 0
        assert link_row.is_active is True


def test_admin_can_change_to_vote_override_and_old_links_are_retired(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    with SessionLocal() as db:
        db.add(
            ClanInvite(
                clan_id=1,
                created_by_user_id=1,
                code="old-reviewed-link",
                is_active=True,
                max_uses=0,
                uses=0,
                created_at=datetime.now(timezone.utc),
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            )
        )
        db.commit()

    change_res = client.patch(
        "/clans/1/admission-policy",
        json={
            "admission_mode": "community_vote",
            "voting_admin_override": True,
        },
        headers={"X-Clan-Id": "1"},
    )
    assert change_res.status_code == 200, change_res.text
    changed = change_res.json()
    assert changed["admission_mode"] == "community_vote"
    assert changed["voting_admin_override"] is True
    assert changed["retired_invites"] == 1

    policy_res = client.get(
        "/clans/1/admission-policy",
        headers={"X-Clan-Id": "1"},
    )
    assert policy_res.status_code == 200, policy_res.text
    assert policy_res.json()["admission_mode"] == "community_vote"
    assert policy_res.json()["voting_admin_override"] is True

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert invite_res.status_code == 200, invite_res.text
    invite = invite_res.json()
    assert invite["admission_mode"] == "community_vote"
    assert invite["voting_admin_override"] is True
    assert invite["max_uses"] is None

    join_res = client.post(
        "/clans/join-requests",
        json=_join_payload(invite["invite_code"]),
    )
    assert join_res.status_code == 201, join_res.text
    request_id = int(join_res.json()["request"]["id"])
    assert join_res.json()["result_status"] == "pending_request_created"

    approve_res = client.post(
        f"/clans/1/join-requests/{request_id}/admin-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert approve_res.status_code == 200, approve_res.text
    assert approve_res.json()["approved_now"] is True
    assert approve_res.json()["admin_approval"] is True


def test_community_vote_admin_override_must_be_explicit(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    change_res = client.patch(
        "/clans/1/admission-policy",
        json={
            "admission_mode": "community_vote",
            "voting_admin_override": False,
        },
        headers={"X-Clan-Id": "1"},
    )
    assert change_res.status_code == 200, change_res.text

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    invite_code = invite_res.json()["invite_code"]
    join_res = client.post("/clans/join-requests", json=_join_payload(invite_code))
    request_id = int(join_res.json()["request"]["id"])

    blocked_res = client.post(
        f"/clans/1/join-requests/{request_id}/admin-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert blocked_res.status_code == 409
    assert (
        blocked_res.json()["detail"]["code"]
        == "community_vote_admin_override_disabled"
    )


def test_enabling_admin_override_applies_to_an_existing_pending_vote_request(
    client,
    override_clan_ctx_admin,
):
    _seed_join_context()
    initial_policy_res = client.patch(
        "/clans/1/admission-policy",
        json={
            "admission_mode": "community_vote",
            "voting_admin_override": False,
        },
        headers={"X-Clan-Id": "1"},
    )
    assert initial_policy_res.status_code == 200, initial_policy_res.text

    invite_res = client.post("/clans/1/invite", headers={"X-Clan-Id": "1"})
    assert invite_res.status_code == 200, invite_res.text
    invite_code = invite_res.json()["invite_code"]
    join_res = client.post("/clans/join-requests", json=_join_payload(invite_code))
    assert join_res.status_code == 201, join_res.text
    request_id = int(join_res.json()["request"]["id"])

    enable_override_res = client.patch(
        "/clans/1/admission-policy",
        json={
            "admission_mode": "community_vote",
            "voting_admin_override": True,
        },
        headers={"X-Clan-Id": "1"},
    )
    assert enable_override_res.status_code == 200, enable_override_res.text

    list_res = client.get(
        "/clans/1/join-requests",
        headers={"X-Clan-Id": "1"},
    )
    assert list_res.status_code == 200, list_res.text
    listed_request = next(
        item for item in list_res.json()["items"] if int(item["id"]) == request_id
    )
    assert listed_request["admission_mode"] == "community_vote"
    assert listed_request["voting_admin_override"] is False
    assert listed_request["reviewer_can_admin_approve"] is True
    assert listed_request["admin_approval_basis"] == "current_community_setting"

    approve_res = client.post(
        f"/clans/1/join-requests/{request_id}/admin-approve",
        headers={"X-Clan-Id": "1"},
    )
    assert approve_res.status_code == 200, approve_res.text
    assert approve_res.json()["approved_now"] is True
    assert (
        approve_res.json()["admin_approval_basis"]
        == "current_community_setting"
    )
    assert approve_res.json()["request"]["status"] == "approved"
