from __future__ import annotations

from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.db.models import MarketplaceMemberCapability, MarketplaceMemberRecurringNeed, User
from app.schemas.member_commerce import MemberCapabilityInput, MemberCommerceProfilePatch, MemberRecurringNeedInput
from app.services.demand_intelligence_service import build_command_centre_intelligence_for_community
from app.services.demand_supply_intelligence_service import (
    find_capability_recipients_for_demand,
    find_suppliers_for_recurring_need,
)
from app.services.member_commerce_profile_service import (
    activate_pending_member_commerce_profile,
    get_member_commerce_profile,
    replace_member_commerce_profile,
)


def _seed() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES
                    (1, 'buyer@example.com', 'hashed', 'member', 'GSN-U-BUYER', 'Buyer', 50),
                    (2, 'member@example.com', 'hashed', 'member', 'GSN-U-MEMBER', 'Member', 50)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, community_code, status, invite_code, invite_uses, created_at)
                VALUES (1, 'Test Community', 'GMFN-C-000001', 'active', 'invite-1', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 1, 'admin', 0), (2, 1, 2, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests (
                    id, clan_id, user_id, title, description, category, urgency,
                    area, payment_mode, allow_trust_credit, status, expires_at, created_at
                ) VALUES (
                    1, 1, 1, 'Need plumbing repairs', 'Pipe leak in Ajah', 'plumbing',
                    'medium', 'Ajah', 'cash', 0, 'open', datetime('now', '+1 day'), CURRENT_TIMESTAMP
                )
                """
            )
        )


def test_member_profile_supports_multiple_activities_and_separate_recurring_needs():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        result = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Plumbing repairs",
                        role_code="repairs",
                        availability_status="available",
                        coverage_scope_type="locality",
                        country_code="NG",
                        region_name="Lagos",
                        locality_name="Ajah",
                    ),
                    MemberCapabilityInput(
                        description="Electrical installation",
                        role_code="installs",
                        availability_status="on_request",
                        coverage_scope_type="remote",
                    ),
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Wholesale electrical parts",
                        category="inputs",
                        area="Lagos",
                        cadence="monthly",
                        seeking_suppliers=False,
                    )
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()

        assert len(result["capabilities"]) == 2
        assert len(result["recurring_needs"]) == 1
        assert result["demand_opportunity_alerts_enabled"] is True
        assert db.query(MarketplaceMemberRecurringNeed).count() == 1
        assert db.execute(text("SELECT COUNT(*) FROM marketplace_requests")).scalar_one() == 1


def test_member_capability_matching_requires_consent_and_excludes_own_shop_duplicate():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                ) VALUES (10, 1, 2, 'Member shop', 'Plumbing repairs', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capabilities (
                    id, public_id, shop_id, owner_description, normalized_description,
                    role_code, mapping_status, claim_basis, is_active, created_by_user_id,
                    created_at, updated_at
                ) VALUES (
                    10, 'SHOP-CAP-10', 10, 'Plumbing repairs', 'plumbing repairs',
                    'repairs', 'unmapped', 'owner_declared', 1, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO user_settings (user_id, demand_opportunity_alerts_enabled)
                VALUES (2, 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capability_availability (
                    capability_id, availability_status, updated_at
                ) VALUES (10, 'available', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capability_coverage (
                    capability_id, scope_type, country_code, region_name, locality_name, created_at
                ) VALUES (10, 'locality', 'NG', 'Lagos', 'Ajah', CURRENT_TIMESTAMP)
                """
            )
        )

    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Plumbing repairs",
                        role_code="repairs",
                        availability_status="available",
                        coverage_scope_type="locality",
                        country_code="NG",
                        region_name="Lagos",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()
        matches = find_capability_recipients_for_demand(
            db,
            demand_id=1,
            current_user_id=1,
        )

    assert len(matches) == 1
    assert matches[0]["user_id"] == 2
    assert matches[0]["shop_id"] == 10


def test_pending_join_profile_activates_only_after_membership_approval_boundary():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Mobile plumbing",
                        role_code="repairs",
                        availability_status="available",
                    )
                ],
                recurring_needs=[],
            ),
            lifecycle_status="pending",
            recurring_status="paused",
            pending_clan_id=1,
        )
        db.commit()
        assert db.query(MarketplaceMemberCapability).one().lifecycle_status == "pending"
        activate_pending_member_commerce_profile(db, user_id=2, clan_id=1)
        db.commit()
        assert db.query(MarketplaceMemberCapability).one().lifecycle_status == "active"


def test_member_can_save_free_form_activity_and_classify_it_later_without_a_shop():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        first = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="I repair solar cold room systems",
                        role_code="other",
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[],
            ),
        )
        db.commit()
        assert first["capabilities"][0]["description"] == "I repair solar cold room systems"
        assert first["capabilities"][0]["concept_id"] is None
        assert db.execute(text("SELECT COUNT(*) FROM marketplace_shops")).scalar_one() == 0

        later = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="I repair solar cold room systems",
                        role_code="professional_service",
                        concept_id=808,
                        taxonomy_release_id=7,
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[],
            ),
        )
        db.commit()

    assert later["capabilities"][0]["description"] == "I repair solar cold room systems"
    assert later["capabilities"][0]["concept_id"] == 808
    assert later["capabilities"][0]["taxonomy_release_id"] == 7


def test_command_centre_counts_member_capabilities_without_exposing_identity():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Bookkeeping",
                        role_code="professional_service",
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Packaging supplies",
                        seeking_suppliers=True,
                    )
                ],
            ),
        )
        db.commit()
        result = build_command_centre_intelligence_for_community(
            db,
            current_user_id=1,
            clan_id=1,
        )

    assert result["capability_summary"]["active_member_capability_count"] == 1
    assert result["capability_summary"]["active_recurring_need_count"] == 1
    assert result["capability_summary"]["recurring_needs_seeking_suppliers_count"] == 1
    assert result["demand_intelligence"]["outcome_totals"] == {
        "matched_request_count": 0,
        "received_reply_count": 0,
        "helpful_reply_count": 0,
        "fulfilled_request_count": 0,
        "evidenced_transaction_count": 0,
        "boundary_note": result["demand_intelligence"]["outcome_totals"]["boundary_note"],
    }
    assert "member@example.com" not in str(result)
    assert "GSN-U-MEMBER" not in str(result)


def test_explicit_recurring_supplier_search_reuses_capability_resolver_and_deduplicates():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES (3, 'supplier@example.com', 'hashed', 'member', 'GSN-U-SUPPLIER', 'Supplier', 50)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (3, 1, 3, 'member', 0)
                """
            )
        )

    with SessionLocal() as db:
        maker = db.get(User, 2)
        supplier = db.get(User, 3)
        replace_member_commerce_profile(
            db,
            user=maker,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Furniture making",
                        role_code="manufactures",
                        availability_status="available",
                        coverage_scope_type="locality",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Timber",
                        category="business input",
                        area="Ajah",
                        seeking_suppliers=True,
                    )
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        replace_member_commerce_profile(
            db,
            user=supplier,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Timber",
                        role_code="sells",
                        availability_status="available",
                        coverage_scope_type="locality",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()
        need = db.query(MarketplaceMemberRecurringNeed).one()
        options = find_suppliers_for_recurring_need(
            db,
            need_id=int(need.id),
            current_user_id=2,
        )
        assert len(options) == 1
        assert options[0]["user_id"] == 3
        assert options[0]["source"] == "member_profile"
        assert options[0]["need_id"] == int(need.id)

        supplier_profile = MemberCommerceProfilePatch(
            capabilities=[
                MemberCapabilityInput(
                    description="Timber",
                    role_code="sells",
                    availability_status="available",
                    coverage_scope_type="locality",
                    locality_name="Ajah",
                )
            ],
            recurring_needs=[],
            demand_opportunity_alerts_enabled=False,
        )
        replace_member_commerce_profile(db, user=supplier, payload=supplier_profile)
        db.commit()
        assert find_suppliers_for_recurring_need(db, need_id=int(need.id), current_user_id=2) == []
