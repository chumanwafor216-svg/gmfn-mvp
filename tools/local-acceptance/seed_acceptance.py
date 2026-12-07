from __future__ import annotations

import os
from datetime import datetime, timezone
from decimal import Decimal

from app.core.security import get_password_hash
from app.db.database import SessionLocal
from app.db.models import Clan, ClanMembership, User, UserSettings


COMMUNITY_CODE = "GSN-LOCAL-ACCEPT"
COMMUNITY_NAME = "GSN Local Acceptance Circle"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _required(name: str) -> str:
    value = str(os.getenv(name, "") or "").strip()
    if not value:
        raise RuntimeError(f"Missing seed environment variable: {name}")
    return value


def _account_specs() -> list[dict[str, str]]:
    return [
        {
            "key": "buyer",
            "email": _required("GSN_ACCEPTANCE_BUYER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_BUYER_PASSWORD"),
            "display_name": "Acceptance Buyer",
            "gmfn_id": "GSN-ACCEPT-BUYER",
            "phone": "+447700900601",
        },
        {
            "key": "seller",
            "email": _required("GSN_ACCEPTANCE_SELLER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_SELLER_PASSWORD"),
            "display_name": "Acceptance Seller",
            "gmfn_id": "GSN-ACCEPT-SELLER",
            "phone": "+447700900602",
        },
        {
            "key": "observer",
            "email": _required("GSN_ACCEPTANCE_OBSERVER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_OBSERVER_PASSWORD"),
            "display_name": "Acceptance Observer",
            "gmfn_id": "GSN-ACCEPT-OBSERVER",
            "phone": "+447700900603",
        },
    ]


def _ensure_user(db, spec: dict[str, str]) -> User:
    user = db.query(User).filter(User.email == spec["email"]).one_or_none()
    if user is None:
        conflicts = (
            db.query(User)
            .filter(
                (User.gmfn_id == spec["gmfn_id"])
                | (User.phone_e164 == spec["phone"])
            )
            .first()
        )
        if conflicts is not None:
            raise RuntimeError(f"Synthetic account identity conflict for {spec['key']}")
        user = User(
            email=spec["email"],
            hashed_password=get_password_hash(spec["password"]),
            display_name=spec["display_name"],
            gmfn_id=spec["gmfn_id"],
            phone_e164=spec["phone"],
            phone_verified_at=_now(),
            role="user",
            personal_pool_balance=Decimal("0.00"),
            merchant_visibility_level="standard",
        )
        db.add(user)
        db.flush()
    else:
        if user.gmfn_id not in (None, spec["gmfn_id"]) or user.phone_e164 not in (None, spec["phone"]):
            raise RuntimeError(f"Existing account {spec['email']} does not match the synthetic identity")
        user.hashed_password = get_password_hash(spec["password"])
        user.display_name = spec["display_name"]
        user.gmfn_id = spec["gmfn_id"]
        user.phone_e164 = spec["phone"]
        user.phone_verified_at = user.phone_verified_at or _now()
    return user


def _ensure_community(db, owner_id: int) -> Clan:
    community = db.query(Clan).filter(Clan.community_code == COMMUNITY_CODE).one_or_none()
    if community is None:
        community = Clan(
            name=COMMUNITY_NAME,
            description="Synthetic local acceptance community. No production members or records.",
            marketplace_name="GSN Local Acceptance Market",
            marketplace_description="Synthetic local acceptance data only.",
            community_code=COMMUNITY_CODE,
            created_by_user_id=owner_id,
            status="active",
            invite_code=f"{COMMUNITY_CODE}-INVITE",
            invite_created_at=_now(),
            invite_max_uses=10,
            invite_uses=0,
        )
        db.add(community)
        db.flush()
    elif community.status != "active":
        raise RuntimeError("Synthetic acceptance community is not active; reset the local environment if it is stale")
    return community


def _ensure_membership(db, community_id: int, user_id: int, role: str) -> None:
    membership = (
        db.query(ClanMembership)
        .filter(ClanMembership.clan_id == community_id, ClanMembership.user_id == user_id)
        .one_or_none()
    )
    if membership is None:
        db.add(
            ClanMembership(
                clan_id=community_id,
                user_id=user_id,
                role=role,
                personal_pool_balance=Decimal("0.00"),
            )
        )
    elif membership.left_at is not None:
        raise RuntimeError(f"Synthetic member {user_id} has left the test community; reset is required")


def _ensure_settings(db, user: User, community_id: int) -> None:
    settings = db.query(UserSettings).filter(UserSettings.user_id == user.id).one_or_none()
    if settings is None:
        db.add(UserSettings(user_id=user.id, preferred_community_id=community_id))
    elif settings.preferred_community_id is None:
        settings.preferred_community_id = community_id


def main() -> None:
    with SessionLocal() as db:
        users = {spec["key"]: _ensure_user(db, spec) for spec in _account_specs()}
        community = _ensure_community(db, users["buyer"].id)
        _ensure_membership(db, community.id, users["buyer"].id, "admin")
        _ensure_membership(db, community.id, users["seller"].id, "user")
        _ensure_membership(db, community.id, users["observer"].id, "user")
        for user in users.values():
            _ensure_settings(db, user, community.id)
        db.commit()
        print(
            "SEED_OK "
            f"community_id={community.id} "
            f"buyer_id={users['buyer'].id} "
            f"seller_id={users['seller'].id} "
            f"observer_id={users['observer'].id}"
        )


if __name__ == "__main__":
    main()
